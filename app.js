(function () {
  "use strict";

  const COEFFICIENTS = Object.freeze({
    distalGastrectomy: -0.315885,
    hypertension: 0.285510,
    stageII: 0.468246,
    stageIII: 1.127607,
    female: -0.215867,
    age: 0.004986,
    diabetes: 0.274052,
    logCA199: 0.074165,
    bmi: 0.021355,
    lmr: 0.003634,
    platelet: -0.001101
  });

  const RISK_GROUPS = Object.freeze({
    low: {
      label: "低危",
      description: "LP不高于0.624，属于模型定义的低危组。",
      incidence: { 3: 0.57, 5: 0.84, 10: 1.69, 15: 1.87 }
    },
    mid: {
      label: "中危",
      description: "LP高于0.624且不高于1.423，属于模型定义的中危组。",
      incidence: { 3: 1.40, 5: 2.35, 10: 3.82, 15: 4.16 }
    },
    high: {
      label: "高危",
      description: "LP高于1.423，属于模型定义的高危组。",
      incidence: { 3: 4.15, 5: 5.16, 10: 7.01, 15: 8.29 }
    }
  });

  const form = document.getElementById("risk-form");
  const resultSection = document.getElementById("result-section");
  const formAlert = document.getElementById("form-alert");

  function numberValue(id) {
    const raw = document.getElementById(id).value.trim();
    return raw === "" ? NaN : Number(raw);
  }

  function getValues() {
    const stage = document.getElementById("stage").value;
    return {
      eligibility: document.getElementById("eligibility").checked,
      age: numberValue("age"),
      sex: document.getElementById("sex").value,
      gastrectomy: document.getElementById("gastrectomy").value,
      stage,
      hypertension: numberValue("hypertension"),
      diabetes: numberValue("diabetes"),
      ca199: numberValue("ca199"),
      bmi: numberValue("bmi"),
      lmr: numberValue("lmr"),
      platelet: numberValue("platelet"),
      distalGastrectomy: document.getElementById("gastrectomy").value === "distal" ? 1 : 0,
      female: document.getElementById("sex").value === "female" ? 1 : 0,
      stageII: stage === "2" ? 1 : 0,
      stageIII: stage === "3" ? 1 : 0
    };
  }

  function clearErrors() {
    form.querySelectorAll(".field-error").forEach((node) => { node.textContent = ""; });
    form.querySelectorAll("[aria-invalid='true']").forEach((node) => node.removeAttribute("aria-invalid"));
    formAlert.hidden = true;
    formAlert.textContent = "";
  }

  function setError(id, message) {
    const input = document.getElementById(id);
    const error = document.getElementById(`${id}-error`);
    if (input) input.setAttribute("aria-invalid", "true");
    if (error) error.textContent = message;
  }

  function validate(values) {
    clearErrors();
    const errors = [];

    if (!values.eligibility) {
      setError("eligibility", "请先确认患者符合模型适用条件。");
      errors.push("eligibility");
    }

    if (!Number.isFinite(values.age) || values.age <= 18 || values.age > 120) {
      setError("age", "请输入大于18且不超过120岁的手术时年龄。");
      errors.push("age");
    }

    [["sex", values.sex], ["gastrectomy", values.gastrectomy], ["stage", values.stage]].forEach(([id, value]) => {
      if (!value) {
        setError(id, "请选择一项。");
        errors.push(id);
      }
    });

    [["hypertension", values.hypertension], ["diabetes", values.diabetes]].forEach(([id, value]) => {
      if (!(value === 0 || value === 1)) {
        setError(id, "请选择一项。");
        errors.push(id);
      }
    });

    if (!Number.isFinite(values.ca199) || values.ca199 < 0) {
      setError("ca199", "请输入不小于0的CA19-9数值。");
      errors.push("ca199");
    }
    if (!Number.isFinite(values.bmi) || values.bmi <= 0) {
      setError("bmi", "请输入大于0的BMI数值。");
      errors.push("bmi");
    }
    if (!Number.isFinite(values.lmr) || values.lmr < 0) {
      setError("lmr", "请输入不小于0的LMR数值。");
      errors.push("lmr");
    }
    if (!Number.isFinite(values.platelet) || values.platelet <= 0) {
      setError("platelet", "请输入大于0的血小板计数。");
      errors.push("platelet");
    }

    if (errors.length) {
      formAlert.textContent = "部分信息缺失或格式不正确，请检查标红项目后重新计算。";
      formAlert.hidden = false;
      document.getElementById(errors[0]).focus();
      return false;
    }

    const warnings = [];
    if (values.age > 100) warnings.push("年龄超过100岁");
    if (values.bmi < 10 || values.bmi > 70) warnings.push("BMI明显偏离常见范围");
    if (values.ca199 > 100000) warnings.push("CA19-9超过100,000 U/mL");
    if (values.lmr > 50) warnings.push("LMR超过50");
    if (values.platelet > 2000) warnings.push("血小板计数超过2,000×10⁹/L");

    if (warnings.length) {
      formAlert.textContent = `请核对：${warnings.join("、")}。如数据无误仍可计算，但结果可能属于模型外推，应谨慎解释。`;
      formAlert.hidden = false;
    }
    return true;
  }

  function calculate(values) {
    const contributions = [
      ["远端胃切除", values.distalGastrectomy, COEFFICIENTS.distalGastrectomy * values.distalGastrectomy],
      ["高血压", values.hypertension, COEFFICIENTS.hypertension * values.hypertension],
      ["pTNM II期", values.stageII, COEFFICIENTS.stageII * values.stageII],
      ["pTNM III期", values.stageIII, COEFFICIENTS.stageIII * values.stageIII],
      ["女性", values.female, COEFFICIENTS.female * values.female],
      ["手术时年龄", `${values.age}岁`, COEFFICIENTS.age * values.age],
      ["糖尿病", values.diabetes, COEFFICIENTS.diabetes * values.diabetes],
      ["ln(CA19-9+1)", Math.log(values.ca199 + 1).toFixed(6), COEFFICIENTS.logCA199 * Math.log(values.ca199 + 1)],
      ["BMI", values.bmi, COEFFICIENTS.bmi * values.bmi],
      ["LMR", values.lmr, COEFFICIENTS.lmr * values.lmr],
      ["血小板计数", values.platelet, COEFFICIENTS.platelet * values.platelet]
    ];

    const lp = contributions.reduce((sum, row) => sum + row[2], 0);
    return { lp, contributions };
  }

  function riskKey(lp) {
    if (lp <= 0.624) return "low";
    if (lp <= 1.423) return "mid";
    return "high";
  }

  function displayResult(calculation) {
    const key = riskKey(calculation.lp);
    const group = RISK_GROUPS[key];
    document.getElementById("lp-score").textContent = calculation.lp.toFixed(3);
    document.getElementById("risk-label").textContent = group.label;
    document.getElementById("risk-description").textContent = group.description;
    document.getElementById("risk-panel").dataset.risk = key;

    document.getElementById("incidence-grid").innerHTML = Object.entries(group.incidence)
      .map(([year, rate]) => `<div class="incidence-item"><span>${year}年</span><strong>${rate.toFixed(2)}%</strong></div>`)
      .join("");

    document.getElementById("formula-display").textContent =
      "LP = −0.315885×远端胃切除 + 0.285510×高血压 + 0.468246×pTNM II期 + 1.127607×pTNM III期 − 0.215867×女性 + 0.004986×年龄 + 0.274052×糖尿病 + 0.074165×ln(CA19-9+1) + 0.021355×BMI + 0.003634×LMR − 0.001101×血小板计数";

    document.getElementById("contribution-body").innerHTML = calculation.contributions
      .map(([name, value, contribution]) => `<tr><td>${name}</td><td>${value}</td><td>${contribution >= 0 ? "+" : ""}${contribution.toFixed(6)}</td></tr>`)
      .join("");
    document.getElementById("contribution-total").textContent = calculation.lp.toFixed(6);

    resultSection.hidden = false;
    resultSection.focus({ preventScroll: true });
    resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = getValues();
    if (!validate(values)) return;
    displayResult(calculate(values));
  });

  form.addEventListener("reset", () => {
    window.setTimeout(() => {
      clearErrors();
      resultSection.hidden = true;
      delete document.getElementById("risk-panel").dataset.risk;
      document.getElementById("calculator").scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  });

  form.addEventListener("input", (event) => {
    const target = event.target;
    if (!target.id) return;
    target.removeAttribute("aria-invalid");
    const error = document.getElementById(`${target.id}-error`);
    if (error) error.textContent = "";
  });

  document.getElementById("print-result").addEventListener("click", () => window.print());

  window.RGMCalculator = Object.freeze({ calculate, riskKey, coefficients: COEFFICIENTS, riskGroups: RISK_GROUPS });
})();
