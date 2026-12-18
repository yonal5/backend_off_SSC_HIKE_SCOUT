export function normalizePassCredential(value) {
  if (
    typeof value !== "string" ||
    value.length > 96
  ) {
    return null;
  }

  const text = value.trim();

  const qr = /^GLGMCT:([0-9a-f]{64})$/i.exec(text);

  if (qr) {
    return {
      kind: "qr",
      token: "GLGMCT:" + qr[1].toLowerCase()
    };
  }

  const short = /^(?:GLGMCT[- :])?([0-9]{3})[- ]?([0-9]{3})$/i.exec(text);

  if (!short) return null;

  const code = short[1] + short[2];

  return {
    kind: "manual",
    code,
    token: "GLGMCT-" + short[1] + "-" + short[2]
  };
}

export function formatManualCode(code) {
  return (
    typeof code === "string" &&
    /^[0-9]{6}$/.test(code)
  )
    ? "GLGMCT-" +
      code.slice(0, 3) +
      "-" +
      code.slice(3)
    : null;
}
