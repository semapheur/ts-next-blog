import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cAbs,
  cSub,
  evalGateAtFraction,
  evaluateAtCursor,
  evaluateGateSequence,
  GATE_DEFINITIONS,
  gateMatrix,
  getDefaultGateParams,
  mat2IsUnitary,
  mat2Mul,
  type GateParams,
  type GateStep,
  type Mat2,
} from "./blochMath";

function matDiffMax(a: Mat2, b: Mat2): number {
  return Math.max(
    cAbs(cSub(a[0][0], b[0][0])),
    cAbs(cSub(a[0][1], b[0][1])),
    cAbs(cSub(a[1][0], b[1][0])),
    cAbs(cSub(a[1][1], b[1][1])),
  );
}

function vecClose(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  tol = 1e-9,
) {
  assert.ok(
    Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol,
    `Expected Bloch [${a.join(", ")}] ≈ [${b.join(", ")}]`,
  );
}

describe("blochMath single-qubit quantum engine", () => {
  it("generates unitary matrices and matching continuous U(1) across all 22 gates", () => {
    for (const def of GATE_DEFINITIONS) {
      const params: GateParams = {
        ...getDefaultGateParams(def.kind),
        theta: 1.23,
        phi: -0.71,
        lambda: 2.15,
        alpha: 0.85,
        powerT: 0.37,
        discreteK: 4,
        nx: 2,
        ny: -1,
        nz: 3,
      };
      const m = gateMatrix(def.kind, params);
      assert.ok(mat2IsUnitary(m, 1e-10), `${def.kind} must be unitary`);

      const uAt1 = evalGateAtFraction(def.kind, params, 1);
      assert.ok(
        matDiffMax(m, uAt1) < 1e-10,
        `${def.kind} U(1) must match exact gate matrix`,
      );

      const uAt0 = evalGateAtFraction(def.kind, params, 0);
      assert.ok(
        matDiffMax(uAt0, gateMatrix("I", params)) < 1e-10,
        `${def.kind} U(0) must be identity`,
      );
    }
  });

  it("matches analytical U(θ,φ,λ) continuous SU(2) decomposition across edge branches", () => {
    const cases: Array<[number, number, number]> = [
      [0, 0, 0],
      [Math.PI, 0, Math.PI],
      [Math.PI / 2, 0, Math.PI], // H
      [2.4, -1.9, 2.8], // triggers w < 0 branch flip
      [Math.PI, Math.PI / 3, -Math.PI / 4],
    ];
    for (const [theta, phi, lambda] of cases) {
      const params: GateParams = {
        ...getDefaultGateParams("U"),
        theta,
        phi,
        lambda,
      };
      const exact = gateMatrix("U", params);
      const fromAxis = evalGateAtFraction("U", params, 0.999999999999);
      assert.ok(
        matDiffMax(exact, fromAxis) < 1e-9,
        `U(${theta},${phi},${lambda}) continuous interpolation mismatch`,
      );
    }
  });

  it("satisfies fundamental gate identities and Bloch coordinate mappings", () => {
    const p = getDefaultGateParams("I");
    assert.ok(matDiffMax(mat2Mul(gateMatrix("S", p), gateMatrix("S", p)), gateMatrix("Z", p)) < 1e-12);
    assert.ok(matDiffMax(mat2Mul(gateMatrix("T", p), gateMatrix("T", p)), gateMatrix("S", p)) < 1e-12);
    assert.ok(matDiffMax(mat2Mul(gateMatrix("SX", p), gateMatrix("SX", p)), gateMatrix("X", p)) < 1e-12);

    const xpHalf = gateMatrix("Xp", { ...p, powerT: 0.5 });
    assert.ok(matDiffMax(xpHalf, gateMatrix("SX", p)) < 1e-12, "X^0.5 equals SX (V)");

    const zpHalf = gateMatrix("Zp", { ...p, powerT: 0.5 });
    assert.ok(matDiffMax(zpHalf, gateMatrix("S", p)) < 1e-12, "Z^0.5 equals S");

    const p3 = gateMatrix("Pk", { ...p, discreteK: 3 });
    assert.ok(matDiffMax(p3, gateMatrix("T", p)) < 1e-12, "P_3 equals T");

    const hxh = mat2Mul(
      gateMatrix("H", p),
      mat2Mul(gateMatrix("X", p), gateMatrix("H", p)),
    );
    assert.ok(matDiffMax(hxh, gateMatrix("Z", p)) < 1e-12, "HXH = Z");
  });

  it("maps standard basis states and preserves Bloch positions under global phase K(α)", () => {
    const steps: GateStep[] = [
      { id: "1", kind: "H", params: getDefaultGateParams("H"), color: "#f59e0b", enabled: true },
      { id: "2", kind: "K", params: { ...getDefaultGateParams("K"), alpha: 1.7 }, color: "#06b6d4", enabled: true },
      { id: "3", kind: "S", params: getDefaultGateParams("S"), color: "#10b981", enabled: true },
    ];
    const evalSeq = evaluateGateSequence(0, 0, steps, "rad");
    assert.equal(evalSeq.activeSteps.length, 3);
    // After H: |+⟩ = [1, 0, 0]
    vecClose(evalSeq.activeSteps[0].outputState.bloch, [1, 0, 0]);
    // After K(1.7): still [+X], global phase shifted
    vecClose(evalSeq.activeSteps[1].outputState.bloch, [1, 0, 0]);
    assert.ok(Math.abs(evalSeq.activeSteps[1].outputState.globalPhase - 1.7) < 1e-9);
    // After S: |+i⟩ = [0, 1, 0]
    vecClose(evalSeq.finalState.bloch, [0, 1, 0]);
  });

  it("traces continuous multi-turn trajectories (> 2π) and evaluates cursor states accurately", () => {
    const rxParams: GateParams = {
      ...getDefaultGateParams("Rx"),
      theta: 3 * Math.PI, // 1.5 full turns around X
    };
    const steps: GateStep[] = [
      { id: "rx", kind: "Rx", params: rxParams, color: "#06b6d4", enabled: true },
    ];
    const evalSeq = evaluateGateSequence(0, 0, steps, "rad");
    assert.ok(evalSeq.activeSteps[0].arcPoints.length > 100);
    // 3π rotation about X maps |0⟩ -> |1⟩
    vecClose(evalSeq.finalState.bloch, [0, 0, -1]);

    // At 1/6 of 3π (= π/2 around X): Rx(π/2)|0⟩ = (|0⟩ - i|1⟩)/√2 -> Bloch [0, -1, 0]
    const mid = evaluateAtCursor(evalSeq, 1 / 6);
    vecClose(mid.currentState.bloch, [0, -1, 0]);
  });

  it("recomputes downstream states and cumulative unitaries when sequence is reordered", () => {
    const stepH: GateStep = { id: "h", kind: "H", params: getDefaultGateParams("H"), color: "#f59e0b", enabled: true };
    const stepS: GateStep = { id: "s", kind: "S", params: getDefaultGateParams("S"), color: "#10b981", enabled: true };

    const hs = evaluateGateSequence(0, 0, [stepH, stepS]);
    const sh = evaluateGateSequence(0, 0, [stepS, stepH]);

    // H then S on |0⟩ gives |+i⟩ = [0, 1, 0]
    vecClose(hs.finalState.bloch, [0, 1, 0]);
    // S then H on |0⟩ gives H|0⟩ = |+⟩ = [1, 0, 0]
    vecClose(sh.finalState.bloch, [1, 0, 0]);
    assert.ok(matDiffMax(hs.totalMatrix, sh.totalMatrix) > 0.5);
  });
});
