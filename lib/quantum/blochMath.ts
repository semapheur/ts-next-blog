export interface Complex {
  re: number;
  im: number;
}

export type Mat2 = [[Complex, Complex], [Complex, Complex]];
export type StateVec2 = [Complex, Complex];
export type BlochVec3 = [number, number, number];

export type GateKind =
  | "I"
  | "X"
  | "Y"
  | "Z"
  | "H"
  | "S"
  | "Sdg"
  | "T"
  | "Tdg"
  | "SX"
  | "SXdg"
  | "Rx"
  | "Ry"
  | "Rz"
  | "Rn"
  | "U"
  | "Xp"
  | "Yp"
  | "Zp"
  | "P"
  | "Pk"
  | "K";

export type GateCategory =
  | "Pauli & Identity"
  | "Clifford & Phase"
  | "Rotations"
  | "Powers & General";

export interface GateParams {
  theta: number;
  phi: number;
  lambda: number;
  alpha: number;
  powerT: number;
  discreteK: number;
  nx: number;
  ny: number;
  nz: number;
}

export interface GateParamField {
  key: keyof GateParams;
  label: string;
  symbol: string;
  kind: "angle" | "scalar" | "int";
  min?: number;
  max?: number;
  step?: number;
}

export interface GateDefinition {
  kind: GateKind;
  name: string;
  shortLabel: string;
  symbolText: string;
  category: GateCategory;
  description: string;
  operatorLatex: string;
  symbolicMatrixLatex: string;
  svgPath?: string;
  keywords: string[];
  paramFields: GateParamField[];
}

export interface AxisAngleDecomposition {
  axis: BlochVec3;
  angle: number;
  globalPhase: number;
}

export interface QubitStateSnapshot {
  alpha: Complex;
  beta: Complex;
  bloch: BlochVec3;
  theta: number;
  phi: number;
  globalPhase: number;
  relativePhase: number;
  prob0: number;
  prob1: number;
}

export interface GateStep {
  id: string;
  kind: GateKind;
  params: GateParams;
  color: string;
  enabled: boolean;
  customLabel?: string;
}

export interface StepEvaluation {
  step: GateStep;
  stepIndex: number;
  displayLabel: string;
  matrix: Mat2;
  axisAngle: AxisAngleDecomposition;
  inputState: QubitStateSnapshot;
  outputState: QubitStateSnapshot;
  cumulativeMatrix: Mat2;
  arcPoints: BlochVec3[];
  arcStates: QubitStateSnapshot[];
}

export interface SequenceEvaluation {
  initialState: QubitStateSnapshot;
  activeSteps: StepEvaluation[];
  finalState: QubitStateSnapshot;
  totalMatrix: Mat2;
}

export interface PlaybackCursorSnapshot {
  cursor: number;
  stepIndex: number | null;
  localFraction: number;
  currentState: QubitStateSnapshot;
  cumulativeMatrix: Mat2;
  activeStep: StepEvaluation | null;
}

export interface BasisPreset {
  id: string;
  label: string;
  ketLatex: string;
  theta: number;
  phi: number;
  description: string;
}

export const GATE_PALETTE = [
  "#f59e0b", // amber
  "#06b6d4", // cyan
  "#10b981", // emerald
  "#8b5cf6", // violet
  "#f43f5e", // rose
  "#38bdf8", // sky
  "#fb923c", // orange
  "#14b8a6", // teal
] as const;

export const BASIS_STATE_PRESETS: BasisPreset[] = [
  {
    id: "0",
    label: "|0⟩",
    ketLatex: "\\ket{0}",
    theta: 0,
    phi: 0,
    description: "Computational north pole (+Z)",
  },
  {
    id: "1",
    label: "|1⟩",
    ketLatex: "\\ket{1}",
    theta: Math.PI,
    phi: 0,
    description: "Computational south pole (−Z)",
  },
  {
    id: "+",
    label: "|+⟩",
    ketLatex: "\\ket{+}",
    theta: Math.PI / 2,
    phi: 0,
    description: "Equal superposition (+X)",
  },
  {
    id: "-",
    label: "|−⟩",
    ketLatex: "\\ket{-}",
    theta: Math.PI / 2,
    phi: Math.PI,
    description: "Equal superposition (−X)",
  },
  {
    id: "+i",
    label: "|+i⟩",
    ketLatex: "\\ket{+i}",
    theta: Math.PI / 2,
    phi: Math.PI / 2,
    description: "Right-circular basis (+Y)",
  },
  {
    id: "-i",
    label: "|−i⟩",
    ketLatex: "\\ket{-i}",
    theta: Math.PI / 2,
    phi: (3 * Math.PI) / 2,
    description: "Left-circular basis (−Y)",
  },
];

export const PI_FRACTION_PRESETS: Array<{ label: string; value: number }> = [
  { label: "−π", value: -Math.PI },
  { label: "−π/2", value: -Math.PI / 2 },
  { label: "−π/4", value: -Math.PI / 4 },
  { label: "0", value: 0 },
  { label: "π/4", value: Math.PI / 4 },
  { label: "π/2", value: Math.PI / 2 },
  { label: "π", value: Math.PI },
  { label: "2π", value: 2 * Math.PI },
];

const INV_SQRT2 = Math.SQRT1_2;
const POLE_EPS = 1e-8;
const ZERO_EPS = 1e-11;

export function c(re: number, im = 0): Complex {
  return {
    re: Math.abs(re) < 1e-14 ? 0 : re,
    im: Math.abs(im) < 1e-14 ? 0 : im,
  };
}

export function cAdd(a: Complex, b: Complex): Complex {
  return c(a.re + b.re, a.im + b.im);
}

export function cSub(a: Complex, b: Complex): Complex {
  return c(a.re - b.re, a.im - b.im);
}

export function cMul(a: Complex, b: Complex): Complex {
  return c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
}

export function cScale(a: Complex, s: number): Complex {
  return c(a.re * s, a.im * s);
}

export function cConj(a: Complex): Complex {
  return c(a.re, -a.im);
}

export function cAbsSq(a: Complex): number {
  return a.re * a.re + a.im * a.im;
}

export function cAbs(a: Complex): number {
  return Math.hypot(a.re, a.im);
}

export function cArg(a: Complex): number {
  if (cAbs(a) < ZERO_EPS) return 0;
  return Math.atan2(a.im, a.re);
}

export function cExpI(angle: number): Complex {
  return c(Math.cos(angle), Math.sin(angle));
}

export function wrapTwoPi(angle: number): number {
  const twoPi = 2 * Math.PI;
  const wrapped = ((angle % twoPi) + twoPi) % twoPi;
  return Math.abs(wrapped - twoPi) < 1e-12 ? 0 : wrapped;
}

export function wrapPi(angle: number): number {
  const w = wrapTwoPi(angle + Math.PI) - Math.PI;
  return Math.abs(w) < 1e-12 ? 0 : w;
}

export function formatAngleValue(
  rad: number,
  unit: "rad" | "deg",
  digits = 3,
): string {
  if (unit === "deg") {
    const deg = (rad * 180) / Math.PI;
    return `${Number(deg.toFixed(Math.max(1, digits - 1)))}°`;
  }
  const piRatio = rad / Math.PI;
  const common: Array<[number, string]> = [
    [0, "0"],
    [1, "π"],
    [-1, "-π"],
    [2, "2π"],
    [-2, "-2π"],
    [0.5, "π/2"],
    [-0.5, "-π/2"],
    [0.25, "π/4"],
    [-0.25, "-π/4"],
    [0.75, "3π/4"],
    [-0.75, "-3π/4"],
    [1.5, "3π/2"],
    [-1.5, "-3π/2"],
    [1 / 3, "π/3"],
    [-1 / 3, "-π/3"],
    [2 / 3, "2π/3"],
    [-2 / 3, "-2π/3"],
    [0.125, "π/8"],
    [-0.125, "-π/8"],
  ];
  for (const [ratio, label] of common) {
    if (Math.abs(piRatio - ratio) < 1e-4) {
      return `${label} rad`;
    }
  }
  return `${Number(rad.toFixed(digits))} rad`;
}

export function cFormat(z: Complex, digits = 3): string {
  const re = Math.abs(z.re) < 0.5 * 10 ** -digits ? 0 : z.re;
  const im = Math.abs(z.im) < 0.5 * 10 ** -digits ? 0 : z.im;
  if (im === 0) return re.toFixed(digits);
  if (re === 0) {
    if (Math.abs(im - 1) < 1e-6) return "i";
    if (Math.abs(im + 1) < 1e-6) return "-i";
    return `${im.toFixed(digits)}i`;
  }
  const sign = im >= 0 ? "+" : "−";
  return `${re.toFixed(digits)} ${sign} ${Math.abs(im).toFixed(digits)}i`;
}

export function cFormatLatex(z: Complex, digits = 3): string {
  const re = Math.abs(z.re) < 0.5 * 10 ** -digits ? 0 : z.re;
  const im = Math.abs(z.im) < 0.5 * 10 ** -digits ? 0 : z.im;
  if (re === 0 && im === 0) return "0";
  if (Math.abs(re - 1) < 1e-6 && im === 0) return "1";
  if (Math.abs(re + 1) < 1e-6 && im === 0) return "-1";
  if (Math.abs(re - INV_SQRT2) < 5e-4 && im === 0) return "\\tfrac{1}{\\sqrt{2}}";
  if (Math.abs(re + INV_SQRT2) < 5e-4 && im === 0) return "-\\tfrac{1}{\\sqrt{2}}";
  if (im === 0) return Number(re.toFixed(digits)).toString();
  if (re === 0) {
    if (Math.abs(im - 1) < 1e-6) return "i";
    if (Math.abs(im + 1) < 1e-6) return "-i";
    return `${Number(im.toFixed(digits))}i`;
  }
  const sign = im >= 0 ? "+" : "-";
  return `${Number(re.toFixed(digits))}${sign}${Number(Math.abs(im).toFixed(digits))}i`;
}

export const MAT2_IDENTITY: Mat2 = [
  [c(1), c(0)],
  [c(0), c(1)],
];

export function mat2Mul(a: Mat2, b: Mat2): Mat2 {
  return [
    [
      cAdd(cMul(a[0][0], b[0][0]), cMul(a[0][1], b[1][0])),
      cAdd(cMul(a[0][0], b[0][1]), cMul(a[0][1], b[1][1])),
    ],
    [
      cAdd(cMul(a[1][0], b[0][0]), cMul(a[1][1], b[1][0])),
      cAdd(cMul(a[1][0], b[0][1]), cMul(a[1][1], b[1][1])),
    ],
  ];
}

export function mat2Adjoint(u: Mat2): Mat2 {
  return [
    [cConj(u[0][0]), cConj(u[1][0])],
    [cConj(u[0][1]), cConj(u[1][1])],
  ];
}

export function mat2Apply(u: Mat2, state: StateVec2): StateVec2 {
  return [
    cAdd(cMul(u[0][0], state[0]), cMul(u[0][1], state[1])),
    cAdd(cMul(u[1][0], state[0]), cMul(u[1][1], state[1])),
  ];
}

export function mat2IsUnitary(u: Mat2, tol = 1e-9): boolean {
  const prod = mat2Mul(mat2Adjoint(u), u);
  return (
    cAbs(cSub(prod[0][0], c(1))) < tol &&
    cAbs(prod[0][1]) < tol &&
    cAbs(prod[1][0]) < tol &&
    cAbs(cSub(prod[1][1], c(1))) < tol
  );
}

export function mat2Det(u: Mat2): Complex {
  return cSub(cMul(u[0][0], u[1][1]), cMul(u[0][1], u[1][0]));
}

export function mat2FormatLatex(u: Mat2, digits = 3): string {
  return `\\begin{bmatrix} ${cFormatLatex(u[0][0], digits)} & ${cFormatLatex(u[0][1], digits)} \\\\ ${cFormatLatex(u[1][0], digits)} & ${cFormatLatex(u[1][1], digits)} \\end{bmatrix}`;
}

export function normalizeState(state: StateVec2): StateVec2 {
  const normSq = cAbsSq(state[0]) + cAbsSq(state[1]);
  if (normSq < ZERO_EPS) {
    return [c(1), c(0)];
  }
  const invNorm = 1 / Math.sqrt(normSq);
  return [cScale(state[0], invNorm), cScale(state[1], invNorm)];
}

export function stateFromAngles(
  theta: number,
  phi: number,
  globalPhase = 0,
): StateVec2 {
  const clampedTheta = Math.max(0, Math.min(Math.PI, theta));
  const phase = cExpI(globalPhase);
  const alpha = cMul(phase, c(Math.cos(clampedTheta / 2)));
  const beta = cMul(
    cExpI(globalPhase + phi),
    c(Math.sin(clampedTheta / 2)),
  );
  return normalizeState([alpha, beta]);
}

export function blochFromState(state: StateVec2): BlochVec3 {
  const [a, b] = normalizeState(state);
  const aConjB = cMul(cConj(a), b);
  const rx = 2 * aConjB.re;
  const ry = 2 * aConjB.im;
  const rz = cAbsSq(a) - cAbsSq(b);
  const len = Math.hypot(rx, ry, rz);
  if (len < ZERO_EPS) return [0, 0, 1];
  return [rx / len, ry / len, rz / len];
}

export function snapshotFromState(
  rawState: StateVec2,
  fallbackPhi = 0,
): QubitStateSnapshot {
  const [alpha, beta] = normalizeState(rawState);
  const prob0 = Math.min(1, Math.max(0, cAbsSq(alpha)));
  const prob1 = Math.min(1, Math.max(0, cAbsSq(beta)));
  const bloch = blochFromState([alpha, beta]);
  const [rx, ry, rz] = bloch;
  const theta = Math.acos(Math.min(1, Math.max(-1, rz)));
  const magAlpha = cAbs(alpha);
  const magBeta = cAbs(beta);
  const phi =
    magAlpha > POLE_EPS && magBeta > POLE_EPS
      ? wrapTwoPi(Math.atan2(ry, rx))
      : wrapTwoPi(fallbackPhi);

  let globalPhase = 0;
  if (magAlpha > POLE_EPS) {
    globalPhase = wrapPi(cArg(alpha));
  } else if (magBeta > POLE_EPS) {
    globalPhase = wrapPi(cArg(beta) - phi);
  }

  const relativePhase =
    magAlpha > POLE_EPS && magBeta > POLE_EPS
      ? wrapTwoPi(cArg(beta) - cArg(alpha))
      : 0;

  return {
    alpha,
    beta,
    bloch,
    theta,
    phi,
    globalPhase,
    relativePhase,
    prob0,
    prob1,
  };
}

export function ketFormatLatex(s: QubitStateSnapshot, digits = 3): string {
  const aStr = cFormatLatex(s.alpha, digits);
  const bStr = cFormatLatex(s.beta, digits);
  const needsParensA =
    (s.alpha.re !== 0 && s.alpha.im !== 0) || aStr.startsWith("-");
  const needsParensB =
    s.beta.re !== 0 && s.beta.im !== 0;

  if (s.prob1 < 1e-6) {
    if (aStr === "1") return "\\ket{0}";
    if (aStr === "-1") return "-\\ket{0}";
    return `${needsParensA ? `(${aStr})` : aStr}\\ket{0}`;
  }
  if (s.prob0 < 1e-6) {
    if (bStr === "1") return "\\ket{1}";
    if (bStr === "-1") return "-\\ket{1}";
    return `${needsParensB ? `(${bStr})` : bStr}\\ket{1}`;
  }
  const left = aStr === "1" ? "\\ket{0}" : `${aStr}\\ket{0}`;
  if (bStr === "1") return `${left} + \\ket{1}`;
  if (bStr === "-1") return `${left} - \\ket{1}`;
  if (bStr.startsWith("-") && !needsParensB) {
    return `${left} - ${bStr.slice(1)}\\ket{1}`;
  }
  return `${left} + ${needsParensB ? `(${bStr})` : bStr}\\ket{1}`;
}

export const GATE_DEFINITIONS: GateDefinition[] = [
  {
    kind: "I",
    name: "Identity",
    shortLabel: "I",
    symbolText: "I",
    category: "Pauli & Identity",
    description: "No-op identity operator leaving state and phase unchanged.",
    operatorLatex: "\\hat{I} = \\ket{0}\\bra{0} + \\ket{1}\\bra{1}",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & 1 \\end{bmatrix}",
    svgPath: "/fig/identity_gate.svg",
    keywords: ["identity", "id", "noop", "wire"],
    paramFields: [],
  },
  {
    kind: "X",
    name: "Pauli-X (NOT)",
    shortLabel: "X",
    symbolText: "X",
    category: "Pauli & Identity",
    description: "Bit-flip rotation by π radians around the Bloch X axis.",
    operatorLatex: "\\hat{X} := \\ket{0}\\bra{1} + \\ket{1}\\bra{0}",
    symbolicMatrixLatex: "\\begin{bmatrix} 0 & 1 \\\\ 1 & 0 \\end{bmatrix}",
    svgPath: "/fig/pauli_x_gate.svg",
    keywords: ["pauli", "x", "not", "bit flip", "sigma_x"],
    paramFields: [],
  },
  {
    kind: "Y",
    name: "Pauli-Y",
    shortLabel: "Y",
    symbolText: "Y",
    category: "Pauli & Identity",
    description: "Combined bit and phase flip by π around the Bloch Y axis.",
    operatorLatex: "\\hat{Y} := -i\\ket{0}\\bra{1} + i\\ket{1}\\bra{0}",
    symbolicMatrixLatex: "\\begin{bmatrix} 0 & -i \\\\ i & 0 \\end{bmatrix}",
    svgPath: "/fig/pauli_y_gate.svg",
    keywords: ["pauli", "y", "sigma_y"],
    paramFields: [],
  },
  {
    kind: "Z",
    name: "Pauli-Z",
    shortLabel: "Z",
    symbolText: "Z",
    category: "Pauli & Identity",
    description: "Phase-flip rotation by π radians around the Bloch Z axis.",
    operatorLatex: "\\hat{Z} := \\ket{0}\\bra{0} - \\ket{1}\\bra{1}",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & -1 \\end{bmatrix}",
    svgPath: "/fig/pauli_z_gate.svg",
    keywords: ["pauli", "z", "phase flip", "sigma_z"],
    paramFields: [],
  },
  {
    kind: "H",
    name: "Hadamard",
    shortLabel: "H",
    symbolText: "H",
    category: "Clifford & Phase",
    description: "Maps |0⟩ ↔ |+⟩ via π rotation about the (X+Z)/√2 diagonal.",
    operatorLatex: "\\hat{H} := \\tfrac{1}{\\sqrt{2}}(\\hat{X} + \\hat{Z})",
    symbolicMatrixLatex: "\\tfrac{1}{\\sqrt{2}}\\begin{bmatrix} 1 & 1 \\\\ 1 & -1 \\end{bmatrix}",
    svgPath: "/fig/hadamard_gate.svg",
    keywords: ["hadamard", "h", "superposition", "basis"],
    paramFields: [],
  },
  {
    kind: "S",
    name: "Phase S (√Z)",
    shortLabel: "S",
    symbolText: "S",
    category: "Clifford & Phase",
    description: "Quarter-turn Z rotation by π/2; equivalent to Z^(1/2).",
    operatorLatex: "\\hat{S} := \\hat{Z}^{1/2} = \\ket{0}\\bra{0} + i\\ket{1}\\bra{1}",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & i \\end{bmatrix}",
    keywords: ["s", "phase", "clifford", "sqrt z"],
    paramFields: [],
  },
  {
    kind: "Sdg",
    name: "S-Dagger (S†)",
    shortLabel: "S†",
    symbolText: "S†",
    category: "Clifford & Phase",
    description: "Inverse quarter-turn Z rotation by −π/2.",
    operatorLatex: "\\hat{S}^\\dagger = \\ket{0}\\bra{0} - i\\ket{1}\\bra{1}",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & -i \\end{bmatrix}",
    keywords: ["s dagger", "sdg", "inverse s", "phase"],
    paramFields: [],
  },
  {
    kind: "T",
    name: "T Gate (π/8)",
    shortLabel: "T",
    symbolText: "T",
    category: "Clifford & Phase",
    description: "Eighth-turn Z rotation by π/4; universal non-Clifford gate.",
    operatorLatex: "\\hat{T} := \\hat{Z}^{1/4} = \\ket{0}\\bra{0} + e^{i\\pi/4}\\ket{1}\\bra{1}",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & e^{i\\pi/4} \\end{bmatrix}",
    keywords: ["t", "pi/8", "non-clifford", "z^1/4"],
    paramFields: [],
  },
  {
    kind: "Tdg",
    name: "T-Dagger (T†)",
    shortLabel: "T†",
    symbolText: "T†",
    category: "Clifford & Phase",
    description: "Inverse eighth-turn Z rotation by −π/4.",
    operatorLatex: "\\hat{T}^\\dagger = \\ket{0}\\bra{0} + e^{-i\\pi/4}\\ket{1}\\bra{1}",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & e^{-i\\pi/4} \\end{bmatrix}",
    keywords: ["t dagger", "tdg", "inverse t"],
    paramFields: [],
  },
  {
    kind: "SX",
    name: "√X / V Gate",
    shortLabel: "√X",
    symbolText: "√X",
    category: "Clifford & Phase",
    description: "Square root of Pauli-X (V = X^(1/2)); π/2 rotation about X.",
    operatorLatex: "\\hat{V} := \\hat{X}^{1/2} = e^{i\\pi/4}\\hat{R}_x(\\pi/2)",
    symbolicMatrixLatex: "\\tfrac{1}{2}\\begin{bmatrix} 1+i & 1-i \\\\ 1-i & 1+i \\end{bmatrix}",
    keywords: ["sx", "sqrt x", "v gate", "x^1/2"],
    paramFields: [],
  },
  {
    kind: "SXdg",
    name: "√X† / V† Gate",
    shortLabel: "√X†",
    symbolText: "√X†",
    category: "Clifford & Phase",
    description: "Adjoint square root of Pauli-X; −π/2 rotation about X.",
    operatorLatex: "\\hat{V}^\\dagger := (\\hat{X}^{1/2})^\\dagger = e^{-i\\pi/4}\\hat{R}_x(-\\pi/2)",
    symbolicMatrixLatex: "\\tfrac{1}{2}\\begin{bmatrix} 1-i & 1+i \\\\ 1+i & 1-i \\end{bmatrix}",
    keywords: ["sxdg", "sqrt x dagger", "v dagger"],
    paramFields: [],
  },
  {
    kind: "Rx",
    name: "Rotation-X",
    shortLabel: "Rx",
    symbolText: "Rx",
    category: "Rotations",
    description: "Continuous SU(2) rotation by angle θ around the X axis.",
    operatorLatex: "\\hat{R}_x(\\theta) := e^{-i\\theta\\hat{X}/2}",
    symbolicMatrixLatex: "\\begin{bmatrix} \\cos(\\tfrac{\\theta}{2}) & -i\\sin(\\tfrac{\\theta}{2}) \\\\ -i\\sin(\\tfrac{\\theta}{2}) & \\cos(\\tfrac{\\theta}{2}) \\end{bmatrix}",
    keywords: ["rx", "rotation x", "parametric"],
    paramFields: [
      { key: "theta", label: "Angle", symbol: "θ", kind: "angle" },
    ],
  },
  {
    kind: "Ry",
    name: "Rotation-Y",
    shortLabel: "Ry",
    symbolText: "Ry",
    category: "Rotations",
    description: "Continuous SU(2) rotation by angle θ around the Y axis.",
    operatorLatex: "\\hat{R}_y(\\theta) := e^{-i\\theta\\hat{Y}/2}",
    symbolicMatrixLatex: "\\begin{bmatrix} \\cos(\\tfrac{\\theta}{2}) & -\\sin(\\tfrac{\\theta}{2}) \\\\ \\sin(\\tfrac{\\theta}{2}) & \\cos(\\tfrac{\\theta}{2}) \\end{bmatrix}",
    keywords: ["ry", "rotation y", "parametric"],
    paramFields: [
      { key: "theta", label: "Angle", symbol: "θ", kind: "angle" },
    ],
  },
  {
    kind: "Rz",
    name: "Rotation-Z",
    shortLabel: "Rz",
    symbolText: "Rz",
    category: "Rotations",
    description: "Continuous SU(2) rotation by angle θ around the Z axis.",
    operatorLatex: "\\hat{R}_z(\\theta) := e^{-i\\theta\\hat{Z}/2}",
    symbolicMatrixLatex: "\\begin{bmatrix} e^{-i\\theta/2} & 0 \\\\ 0 & e^{i\\theta/2} \\end{bmatrix}",
    keywords: ["rz", "rotation z", "parametric"],
    paramFields: [
      { key: "theta", label: "Angle", symbol: "θ", kind: "angle" },
    ],
  },
  {
    kind: "Rn",
    name: "Arbitrary Axis Rn",
    shortLabel: "Rn",
    symbolText: "Rn",
    category: "Rotations",
    description: "Rotation by angle θ around normalized Bloch vector n̂ = (nx, ny, nz).",
    operatorLatex: "\\hat{R}_{\\hat{n}}(\\theta) := e^{-i\\theta(\\hat{n}\\cdot\\boldsymbol{\\sigma})/2}",
    symbolicMatrixLatex: "\\cos\\tfrac{\\theta}{2}\\hat{I} - i\\sin\\tfrac{\\theta}{2}(n_x\\hat{X}+n_y\\hat{Y}+n_z\\hat{Z})",
    keywords: ["rn", "axis", "arbitrary", "su2", "unit vector"],
    paramFields: [
      { key: "theta", label: "Angle", symbol: "θ", kind: "angle" },
      { key: "nx", label: "Axis nx", symbol: "nx", kind: "scalar", min: -1, max: 1, step: 0.1 },
      { key: "ny", label: "Axis ny", symbol: "ny", kind: "scalar", min: -1, max: 1, step: 0.1 },
      { key: "nz", label: "Axis nz", symbol: "nz", kind: "scalar", min: -1, max: 1, step: 0.1 },
    ],
  },
  {
    kind: "U",
    name: "General Unitary U(θ,φ,λ)",
    shortLabel: "U",
    symbolText: "U",
    category: "Powers & General",
    description: "Universal single-qubit unitary parameterized by three Euler angles.",
    operatorLatex: "U(\\theta,\\phi,\\lambda) = R_z(\\phi)\\,R_y(\\theta)\\,R_z(\\lambda)\\,e^{i(\\phi+\\lambda)/2}",
    symbolicMatrixLatex: "\\begin{bmatrix} \\cos(\\tfrac{\\theta}{2}) & -e^{i\\lambda}\\sin(\\tfrac{\\theta}{2}) \\\\ e^{i\\phi}\\sin(\\tfrac{\\theta}{2}) & e^{i(\\phi+\\lambda)}\\cos(\\tfrac{\\theta}{2}) \\end{bmatrix}",
    keywords: ["u", "u3", "unitary", "euler", "general"],
    paramFields: [
      { key: "theta", label: "Angle θ", symbol: "θ", kind: "angle" },
      { key: "phi", label: "Phase φ", symbol: "φ", kind: "angle" },
      { key: "lambda", label: "Phase λ", symbol: "λ", kind: "angle" },
    ],
  },
  {
    kind: "Xp",
    name: "X Power (Xᵗ)",
    shortLabel: "Xᵗ",
    symbolText: "Xᵗ",
    category: "Powers & General",
    description: "Fractional power of Pauli-X; matches V at t = 0.5 and X at t = 1.",
    operatorLatex: "\\hat{X}^t := e^{i\\pi t/2}\\hat{R}_x(\\pi t)",
    symbolicMatrixLatex: "e^{i\\pi t/2}\\begin{bmatrix} \\cos(\\tfrac{\\pi t}{2}) & -i\\sin(\\tfrac{\\pi t}{2}) \\\\ -i\\sin(\\tfrac{\\pi t}{2}) & \\cos(\\tfrac{\\pi t}{2}) \\end{bmatrix}",
    keywords: ["x power", "xt", "fractional", "power"],
    paramFields: [
      { key: "powerT", label: "Power t", symbol: "t", kind: "scalar", min: -4, max: 4, step: 0.125 },
    ],
  },
  {
    kind: "Yp",
    name: "Y Power (Yᵗ)",
    shortLabel: "Yᵗ",
    symbolText: "Yᵗ",
    category: "Powers & General",
    description: "Fractional power of Pauli-Y with phase matching the eigenspace convention.",
    operatorLatex: "\\hat{Y}^t := e^{i\\pi t/2}\\hat{R}_y(\\pi t)",
    symbolicMatrixLatex: "e^{i\\pi t/2}\\begin{bmatrix} \\cos(\\tfrac{\\pi t}{2}) & -\\sin(\\tfrac{\\pi t}{2}) \\\\ \\sin(\\tfrac{\\pi t}{2}) & \\cos(\\tfrac{\\pi t}{2}) \\end{bmatrix}",
    keywords: ["y power", "yt", "fractional", "power"],
    paramFields: [
      { key: "powerT", label: "Power t", symbol: "t", kind: "scalar", min: -4, max: 4, step: 0.125 },
    ],
  },
  {
    kind: "Zp",
    name: "Z Power (Zᵗ)",
    shortLabel: "Zᵗ",
    symbolText: "Zᵗ",
    category: "Powers & General",
    description: "Fractional power of Pauli-Z; matches S at t = 0.5 and T at t = 0.25.",
    operatorLatex: "\\hat{Z}^t := e^{i\\pi t/2}\\hat{R}_z(\\pi t)",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & e^{i\\pi t} \\end{bmatrix}",
    keywords: ["z power", "zt", "fractional", "power"],
    paramFields: [
      { key: "powerT", label: "Power t", symbol: "t", kind: "scalar", min: -4, max: 4, step: 0.125 },
    ],
  },
  {
    kind: "P",
    name: "Phase Shift P(α)",
    shortLabel: "P(α)",
    symbolText: "P",
    category: "Powers & General",
    description: "Shifts relative |1⟩ phase by α radians around Z; equivalent to Z^(α/π).",
    operatorLatex: "\\hat{P}(\\alpha) := \\ket{0}\\bra{0} + e^{i\\alpha}\\ket{1}\\bra{1}",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & e^{i\\alpha} \\end{bmatrix}",
    svgPath: "/fig/phaseshift_gate.svg",
    keywords: ["phase shift", "p", "alpha", "relative phase"],
    paramFields: [
      { key: "alpha", label: "Phase α", symbol: "α", kind: "angle" },
    ],
  },
  {
    kind: "Pk",
    name: "Discrete Phase Pₖ",
    shortLabel: "Pₖ",
    symbolText: "Pₖ",
    category: "Powers & General",
    description: "Dyadic QFT phase shift P(2π / 2^k) = Z^(2^(1−k)).",
    operatorLatex: "\\hat{P}_k := \\hat{P}\\!\\left(\\tfrac{2\\pi}{2^k}\\right) = \\hat{Z}^{2^{1-k}}",
    symbolicMatrixLatex: "\\begin{bmatrix} 1 & 0 \\\\ 0 & e^{i 2\\pi / 2^k} \\end{bmatrix}",
    keywords: ["discrete phase", "pk", "qft", "fourier", "dyadic"],
    paramFields: [
      { key: "discreteK", label: "Order k", symbol: "k", kind: "int", min: 0, max: 10, step: 1 },
    ],
  },
  {
    kind: "K",
    name: "Phase-Factor K(α)",
    shortLabel: "K(α)",
    symbolText: "K",
    category: "Powers & General",
    description: "Global phase operator e^(iα)I: leaves Bloch vector unchanged while shifting state phase.",
    operatorLatex: "\\hat{K}(\\alpha) := e^{i\\alpha}\\hat{I}",
    symbolicMatrixLatex: "\\begin{bmatrix} e^{i\\alpha} & 0 \\\\ 0 & e^{i\\alpha} \\end{bmatrix}",
    svgPath: "/fig/phasefactor_gate.svg",
    keywords: ["global phase", "phase factor", "k", "scalar phase"],
    paramFields: [
      { key: "alpha", label: "Phase α", symbol: "α", kind: "angle" },
    ],
  },
];

export const GATE_DEFINITION_MAP: Record<GateKind, GateDefinition> =
  Object.fromEntries(GATE_DEFINITIONS.map((d) => [d.kind, d])) as Record<
    GateKind,
    GateDefinition
  >;

export function getDefaultGateParams(kind: GateKind): GateParams {
  switch (kind) {
    case "U":
      return {
        theta: Math.PI / 2,
        phi: 0,
        lambda: Math.PI,
        alpha: Math.PI / 2,
        powerT: 0.5,
        discreteK: 3,
        nx: 1,
        ny: 1,
        nz: 0,
      };
    case "Rn":
      return {
        theta: Math.PI / 2,
        phi: 0,
        lambda: 0,
        alpha: Math.PI / 2,
        powerT: 0.5,
        discreteK: 3,
        nx: 1,
        ny: 0,
        nz: 1,
      };
    default:
      return {
        theta: Math.PI / 2,
        phi: 0,
        lambda: 0,
        alpha: Math.PI / 2,
        powerT: 0.5,
        discreteK: 3,
        nx: 1,
        ny: 0,
        nz: 0,
      };
  }
}

export function normalizeAxis3(nx: number, ny: number, nz: number): BlochVec3 {
  const len = Math.hypot(nx, ny, nz);
  if (!Number.isFinite(len) || len < ZERO_EPS) {
    return [0, 0, 1];
  }
  return [nx / len, ny / len, nz / len];
}

export function rotationMatrixFromAxisAngle(
  axis: BlochVec3,
  angle: number,
  globalPhase = 0,
): Mat2 {
  const [nx, ny, nz] = normalizeAxis3(axis[0], axis[1], axis[2]);
  const half = angle / 2;
  const w = Math.cos(half);
  const s = Math.sin(half);
  const phase = cExpI(globalPhase);

  // exp(i*globalPhase) * (w*I - i*s*(nx*X + ny*Y + nz*Z))
  const m00 = cMul(phase, c(w, -s * nz));
  const m01 = cMul(phase, c(-s * ny, -s * nx));
  const m10 = cMul(phase, c(s * ny, -s * nx));
  const m11 = cMul(phase, c(w, s * nz));
  return [
    [m00, m01],
    [m10, m11],
  ];
}

export function gateToAxisAngle(
  kind: GateKind,
  params: GateParams,
): AxisAngleDecomposition {
  switch (kind) {
    case "I":
      return { axis: [0, 0, 1], angle: 0, globalPhase: 0 };
    case "X":
      return { axis: [1, 0, 0], angle: Math.PI, globalPhase: Math.PI / 2 };
    case "Y":
      return { axis: [0, 1, 0], angle: Math.PI, globalPhase: Math.PI / 2 };
    case "Z":
      return { axis: [0, 0, 1], angle: Math.PI, globalPhase: Math.PI / 2 };
    case "H":
      return {
        axis: [INV_SQRT2, 0, INV_SQRT2],
        angle: Math.PI,
        globalPhase: Math.PI / 2,
      };
    case "S":
      return { axis: [0, 0, 1], angle: Math.PI / 2, globalPhase: Math.PI / 4 };
    case "Sdg":
      return { axis: [0, 0, 1], angle: -Math.PI / 2, globalPhase: -Math.PI / 4 };
    case "T":
      return { axis: [0, 0, 1], angle: Math.PI / 4, globalPhase: Math.PI / 8 };
    case "Tdg":
      return { axis: [0, 0, 1], angle: -Math.PI / 4, globalPhase: -Math.PI / 8 };
    case "SX":
      return { axis: [1, 0, 0], angle: Math.PI / 2, globalPhase: Math.PI / 4 };
    case "SXdg":
      return { axis: [1, 0, 0], angle: -Math.PI / 2, globalPhase: -Math.PI / 4 };
    case "Rx":
      return { axis: [1, 0, 0], angle: params.theta, globalPhase: 0 };
    case "Ry":
      return { axis: [0, 1, 0], angle: params.theta, globalPhase: 0 };
    case "Rz":
      return { axis: [0, 0, 1], angle: params.theta, globalPhase: 0 };
    case "Rn":
      return {
        axis: normalizeAxis3(params.nx, params.ny, params.nz),
        angle: params.theta,
        globalPhase: 0,
      };
    case "Xp":
      return {
        axis: [1, 0, 0],
        angle: Math.PI * params.powerT,
        globalPhase: (Math.PI * params.powerT) / 2,
      };
    case "Yp":
      return {
        axis: [0, 1, 0],
        angle: Math.PI * params.powerT,
        globalPhase: (Math.PI * params.powerT) / 2,
      };
    case "Zp":
      return {
        axis: [0, 0, 1],
        angle: Math.PI * params.powerT,
        globalPhase: (Math.PI * params.powerT) / 2,
      };
    case "P":
      return {
        axis: [0, 0, 1],
        angle: params.alpha,
        globalPhase: params.alpha / 2,
      };
    case "Pk": {
      const k = Math.max(0, Math.round(params.discreteK));
      const angle = (2 * Math.PI) / 2 ** k;
      return {
        axis: [0, 0, 1],
        angle,
        globalPhase: angle / 2,
      };
    }
    case "K":
      return {
        axis: [0, 0, 1],
        angle: 0,
        globalPhase: params.alpha,
      };
    case "U": {
      const { theta, phi, lambda } = params;
      const halfSum = (phi + lambda) / 2;
      const halfDiff = (phi - lambda) / 2;
      const cosHalfTheta = Math.cos(theta / 2);
      const sinHalfTheta = Math.sin(theta / 2);

      let w = cosHalfTheta * Math.cos(halfSum);
      let vx = -sinHalfTheta * Math.sin(halfDiff);
      let vy = sinHalfTheta * Math.cos(halfDiff);
      let vz = cosHalfTheta * Math.sin(halfSum);
      let gamma = halfSum;

      if (w < 0) {
        w = -w;
        vx = -vx;
        vy = -vy;
        vz = -vz;
        gamma += Math.PI;
      }

      const sinHalfOmega = Math.hypot(vx, vy, vz);
      if (sinHalfOmega < ZERO_EPS) {
        return {
          axis: [0, 0, 1],
          angle: 0,
          globalPhase: wrapPi(gamma),
        };
      }

      const omega = 2 * Math.atan2(sinHalfOmega, w);
      return {
        axis: [vx / sinHalfOmega, vy / sinHalfOmega, vz / sinHalfOmega],
        angle: omega,
        globalPhase: wrapPi(gamma),
      };
    }
  }
}

export function gateMatrix(kind: GateKind, params: GateParams): Mat2 {
  switch (kind) {
    case "I":
      return MAT2_IDENTITY;
    case "X":
      return [
        [c(0), c(1)],
        [c(1), c(0)],
      ];
    case "Y":
      return [
        [c(0), c(0, -1)],
        [c(0, 1), c(0)],
      ];
    case "Z":
      return [
        [c(1), c(0)],
        [c(0), c(-1)],
      ];
    case "H":
      return [
        [c(INV_SQRT2), c(INV_SQRT2)],
        [c(INV_SQRT2), c(-INV_SQRT2)],
      ];
    case "S":
      return [
        [c(1), c(0)],
        [c(0), c(0, 1)],
      ];
    case "Sdg":
      return [
        [c(1), c(0)],
        [c(0), c(0, -1)],
      ];
    case "T":
      return [
        [c(1), c(0)],
        [c(0), cExpI(Math.PI / 4)],
      ];
    case "Tdg":
      return [
        [c(1), c(0)],
        [c(0), cExpI(-Math.PI / 4)],
      ];
    case "SX":
      return [
        [c(0.5, 0.5), c(0.5, -0.5)],
        [c(0.5, -0.5), c(0.5, 0.5)],
      ];
    case "SXdg":
      return [
        [c(0.5, -0.5), c(0.5, 0.5)],
        [c(0.5, 0.5), c(0.5, -0.5)],
      ];
    case "Rx":
      return rotationMatrixFromAxisAngle([1, 0, 0], params.theta, 0);
    case "Ry":
      return rotationMatrixFromAxisAngle([0, 1, 0], params.theta, 0);
    case "Rz":
      return rotationMatrixFromAxisAngle([0, 0, 1], params.theta, 0);
    case "Rn":
      return rotationMatrixFromAxisAngle(
        normalizeAxis3(params.nx, params.ny, params.nz),
        params.theta,
        0,
      );
    case "Xp":
      return rotationMatrixFromAxisAngle(
        [1, 0, 0],
        Math.PI * params.powerT,
        (Math.PI * params.powerT) / 2,
      );
    case "Yp":
      return rotationMatrixFromAxisAngle(
        [0, 1, 0],
        Math.PI * params.powerT,
        (Math.PI * params.powerT) / 2,
      );
    case "Zp":
      return [
        [c(1), c(0)],
        [c(0), cExpI(Math.PI * params.powerT)],
      ];
    case "P":
      return [
        [c(1), c(0)],
        [c(0), cExpI(params.alpha)],
      ];
    case "Pk": {
      const k = Math.max(0, Math.round(params.discreteK));
      return [
        [c(1), c(0)],
        [c(0), cExpI((2 * Math.PI) / 2 ** k)],
      ];
    }
    case "K": {
      const factor = cExpI(params.alpha);
      return [
        [factor, c(0)],
        [c(0), factor],
      ];
    }
    case "U": {
      const { theta, phi, lambda } = params;
      const cosHalf = Math.cos(theta / 2);
      const sinHalf = Math.sin(theta / 2);
      return [
        [c(cosHalf), cScale(cExpI(lambda), -sinHalf)],
        [cScale(cExpI(phi), sinHalf), cScale(cExpI(phi + lambda), cosHalf)],
      ];
    }
  }
}

export function evalGateAtFraction(
  kind: GateKind,
  params: GateParams,
  fraction: number,
): Mat2 {
  const s = Math.max(0, Math.min(1, fraction));
  if (s === 0) return MAT2_IDENTITY;
  if (s === 1) return gateMatrix(kind, params);
  const { axis, angle, globalPhase } = gateToAxisAngle(kind, params);
  return rotationMatrixFromAxisAngle(axis, angle * s, globalPhase * s);
}

export function formatGateLabel(
  kind: GateKind,
  params: GateParams,
  unit: "rad" | "deg" = "rad",
): string {
  const def = GATE_DEFINITION_MAP[kind];
  switch (kind) {
    case "Rx":
    case "Ry":
    case "Rz":
    case "Rn":
      return `${def.shortLabel}(${formatAngleValue(params.theta, unit, 2).replace(" rad", "")})`;
    case "U":
      return `U(${formatAngleValue(params.theta, unit, 2).replace(" rad", "")},${formatAngleValue(params.phi, unit, 2).replace(" rad", "")},${formatAngleValue(params.lambda, unit, 2).replace(" rad", "")})`;
    case "Xp":
      return `X^${Number(params.powerT.toFixed(2))}`;
    case "Yp":
      return `Y^${Number(params.powerT.toFixed(2))}`;
    case "Zp":
      return `Z^${Number(params.powerT.toFixed(2))}`;
    case "P":
      return `P(${formatAngleValue(params.alpha, unit, 2).replace(" rad", "")})`;
    case "Pk":
      return `P_${Math.max(0, Math.round(params.discreteK))}`;
    case "K":
      return `K(${formatAngleValue(params.alpha, unit, 2).replace(" rad", "")})`;
    default:
      return def.shortLabel;
  }
}

export function resampleGateArc(
  kind: GateKind,
  params: GateParams,
  inputState: QubitStateSnapshot,
  minSegments = 36,
): { arcPoints: BlochVec3[]; arcStates: QubitStateSnapshot[] } {
  const aa = gateToAxisAngle(kind, params);
  const angleMag = Math.abs(aa.angle);
  const segments = Math.max(
    minSegments,
    Math.min(256, Math.ceil((angleMag / Math.PI) * 48)),
  );
  const inputVec: StateVec2 = [inputState.alpha, inputState.beta];
  const arcPoints: BlochVec3[] = [];
  const arcStates: QubitStateSnapshot[] = [];
  let prevPhi = inputState.phi;

  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    const u = evalGateAtFraction(kind, params, s);
    const st = mat2Apply(u, inputVec);
    const snap = snapshotFromState(st, prevPhi);
    prevPhi = snap.phi;
    arcPoints.push(snap.bloch);
    arcStates.push(snap);
  }

  return { arcPoints, arcStates };
}

export function evaluateGateSequence(
  initialTheta: number,
  initialPhi: number,
  steps: GateStep[],
  angleUnit: "rad" | "deg" = "rad",
): SequenceEvaluation {
  const initialRaw = stateFromAngles(initialTheta, initialPhi, 0);
  const initialState = snapshotFromState(initialRaw, initialPhi);

  const activeSteps: StepEvaluation[] = [];
  let currentState = initialState;
  let cumulativeMatrix: Mat2 = MAT2_IDENTITY;

  steps.forEach((step) => {
    if (!step.enabled) return;
    const stepIndex = activeSteps.length;
    const matrix = gateMatrix(step.kind, step.params);
    const axisAngle = gateToAxisAngle(step.kind, step.params);
    const nextRaw = mat2Apply(matrix, [currentState.alpha, currentState.beta]);
    const outputState = snapshotFromState(nextRaw, currentState.phi);
    cumulativeMatrix = mat2Mul(matrix, cumulativeMatrix);
    const { arcPoints, arcStates } = resampleGateArc(
      step.kind,
      step.params,
      currentState,
    );

    activeSteps.push({
      step,
      stepIndex,
      displayLabel:
        step.customLabel?.trim() ||
        formatGateLabel(step.kind, step.params, angleUnit),
      matrix,
      axisAngle,
      inputState: currentState,
      outputState,
      cumulativeMatrix,
      arcPoints,
      arcStates,
    });

    currentState = outputState;
  });

  return {
    initialState,
    activeSteps,
    finalState: currentState,
    totalMatrix: cumulativeMatrix,
  };
}

export function evaluateAtCursor(
  evaluation: SequenceEvaluation,
  rawCursor: number,
): PlaybackCursorSnapshot {
  const total = evaluation.activeSteps.length;
  if (total === 0) {
    return {
      cursor: 0,
      stepIndex: null,
      localFraction: 0,
      currentState: evaluation.initialState,
      cumulativeMatrix: MAT2_IDENTITY,
      activeStep: null,
    };
  }

  const cursor = Math.max(0, Math.min(total, rawCursor));
  if (cursor <= 0) {
    return {
      cursor: 0,
      stepIndex: 0,
      localFraction: 0,
      currentState: evaluation.initialState,
      cumulativeMatrix: MAT2_IDENTITY,
      activeStep: evaluation.activeSteps[0],
    };
  }

  if (cursor >= total) {
    const last = evaluation.activeSteps[total - 1];
    return {
      cursor: total,
      stepIndex: total - 1,
      localFraction: 1,
      currentState: last.outputState,
      cumulativeMatrix: evaluation.totalMatrix,
      activeStep: last,
    };
  }

  const stepIndex = Math.min(total - 1, Math.floor(cursor));
  const localFraction = cursor - stepIndex;
  const stepEval = evaluation.activeSteps[stepIndex];
  const prevMatrix =
    stepIndex > 0
      ? evaluation.activeSteps[stepIndex - 1].cumulativeMatrix
      : MAT2_IDENTITY;

  const partialU = evalGateAtFraction(
    stepEval.step.kind,
    stepEval.step.params,
    localFraction,
  );
  const currentRaw = mat2Apply(partialU, [
    stepEval.inputState.alpha,
    stepEval.inputState.beta,
  ]);
  const currentState = snapshotFromState(
    currentRaw,
    stepEval.inputState.phi,
  );
  const cumulativeMatrix = mat2Mul(partialU, prevMatrix);

  return {
    cursor,
    stepIndex,
    localFraction,
    currentState,
    cumulativeMatrix,
    activeStep: stepEval,
  };
}
