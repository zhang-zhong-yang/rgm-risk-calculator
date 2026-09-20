import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");

function elementStub() {
  return {
    value: "",
    checked: false,
    hidden: false,
    textContent: "",
    innerHTML: "",
    dataset: {},
    querySelectorAll: () => [],
    addEventListener: () => {},
    setAttribute: () => {},
    removeAttribute: () => {},
    focus: () => {},
    scrollIntoView: () => {}
  };
}

const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, elementStub());
    return elements.get(id);
  }
};
const window = { print: () => {}, setTimeout };

vm.runInNewContext(source, { document, window, console, Math, Number, Object, setTimeout });
const calculator = window.RGMCalculator;

assert.ok(calculator, "Calculator API was not exposed.");
assert.equal(calculator.cutpoints.lowToIntermediate, 1.09185655242352);
assert.equal(calculator.cutpoints.intermediateToHigh, 1.80834106236622);
assert.equal(calculator.riskKey(1.09185655242352), "low");
assert.equal(calculator.riskKey(1.09185655242353), "mid");
assert.equal(calculator.riskKey(1.80834106236622), "mid");
assert.equal(calculator.riskKey(1.80834106236623), "high");

const cases = [
  {
    name: "reference-pattern low-risk case",
    values: { distalGastrectomy: 0, hypertension: 0, stageII: 0, stageIII: 0, female: 0, age: 50, diabetes: 0, ca199: 0, bmi: 20, adjuvantChemotherapy: 0 },
    expectedLP: 0.8554973935536605,
    expectedGroup: "low"
  },
  {
    name: "mixed intermediate-risk case",
    values: { distalGastrectomy: 1, hypertension: 1, stageII: 1, stageIII: 0, female: 1, age: 65, diabetes: 1, ca199: 20, bmi: 24, adjuvantChemotherapy: 1 },
    expectedLP: 1.7705828147132647,
    expectedGroup: "mid"
  },
  {
    name: "stage III high-risk case",
    values: { distalGastrectomy: 0, hypertension: 1, stageII: 0, stageIII: 1, female: 0, age: 70, diabetes: 1, ca199: 100, bmi: 30, adjuvantChemotherapy: 1 },
    expectedLP: 3.3173470739265967,
    expectedGroup: "high"
  }
];

for (const testCase of cases) {
  const result = calculator.calculate(testCase.values);
  assert.ok(Math.abs(result.lp - testCase.expectedLP) < 1e-12, `${testCase.name}: LP mismatch`);
  assert.equal(calculator.riskKey(result.lp), testCase.expectedGroup, `${testCase.name}: group mismatch`);
  assert.equal(result.contributions.length, 10, `${testCase.name}: expected 10 regression terms`);
}

assert.deepEqual(
  JSON.parse(JSON.stringify(calculator.riskGroups.low.incidence)),
  { 3: 0.52, 5: 0.77, 10: 1.62, 15: 1.79 }
);
assert.deepEqual(
  JSON.parse(JSON.stringify(calculator.riskGroups.mid.incidence)),
  { 3: 1.39, 5: 2.16, 10: 3.75, 15: 4.25 }
);
assert.deepEqual(
  JSON.parse(JSON.stringify(calculator.riskGroups.high.incidence)),
  { 3: 3.89, 5: 5.19, 10: 6.84, 15: 7.87 }
);

console.log("FG9 calculator verification passed: coefficients, cutpoints, three LP cases, risk groups, and cumulative-incidence references are consistent.");
