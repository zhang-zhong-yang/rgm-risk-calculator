(function () {
  "use strict";

  const COEFFICIENTS = Object.freeze({
    distalGastrectomy: -0.329146107199789,
    hypertension: 0.259222103902265,
    stageII: 0.418999395256503,
    stageIII: 1.07998725816753,
    female: -0.233885509482499,
    age: 0.00614712429501161,
    diabetes: 0.252060773741624,
    logCA199: 0.0812218009178297,
    bmi: 0.027407058940154,
    adjuvantChemotherapy: 0.0987180694290726
  });

  const CUTPOINTS = Object.freeze({
    lowToIntermediate: 1.09185655242352,
    intermediateToHigh: 1.80834106236622
  });

  const RISK_GROUPS = Object.freeze({
    low: {
      label: "低危",
      description: "LP不高于1.092，属于模型定义的低危组。",
      incidence: { 3: 0.52, 5: 0.77, 10: 1.62, 15: 1.79 }
    },
    mid: {
      label: "中危",
      description: "LP高于1.092且不高于1.808，属于模型定义的中危组。",
      incidence: { 3: 1.39, 5: 2.16, 10: 3.75, 15: 4.25 }
    },
    high: {
      label: "高危",
      description: "LP高于1.808，属于模型定义的高危组。",
      incidence: { 3: 3.89, 5: 5.19, 10: 6.84, 15: 7.87 }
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
      adjuvantChemotherapy: numberValue("adjuvant-chemotherapy"),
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

    [["hypertension", values.hypertension], ["diabetes", values.diabetes], ["adjuvant-chemotherapy", values.adjuvantChemotherapy]].forEach(([id, value]) => {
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
      ["术后辅助化疗", values.adjuvantChemotherapy, COEFFICIENTS.adjuvantChemotherapy * values.adjuvantChemotherapy]
    ];

    const lp = contributions.reduce((sum, row) => sum + row[2], 0);
    return { lp, contributions };
  }

  function riskKey(lp) {
    if (lp <= CUTPOINTS.lowToIntermediate) return "low";
    if (lp <= CUTPOINTS.intermediateToHigh) return "mid";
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
      "LP = −0.329146×远端胃切除 + 0.259222×高血压 + 0.418999×pTNM II期 + 1.079987×pTNM III期 − 0.233886×女性 + 0.006147×年龄 + 0.252061×糖尿病 + 0.081222×ln(CA19-9+1) + 0.027407×BMI + 0.098718×术后辅助化疗";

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

  window.RGMCalculator = Object.freeze({ calculate, riskKey, coefficients: COEFFICIENTS, cutpoints: CUTPOINTS, riskGroups: RISK_GROUPS });
})();
