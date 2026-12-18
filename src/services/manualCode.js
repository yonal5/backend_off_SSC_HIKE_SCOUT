import { createHash, randomInt } from "node:crypto";

import QRPass from "../models/QRPass.js";
import QRManualCode from "../models/QRManualCode.js";

import { formatManualCode } from "./manualCodeFormat.js";

// GENERATE FINGERPRINT

export const fingerprint = value =>
  createHash("sha256")
    .update(value)
    .digest("hex");

// GENERATE UNIQUE MANUAL CODE

export async function ensureManualCode(pass) {
  const tokenHash = fingerprint(pass.token);

  for (let attempt = 0; attempt < 48; attempt++) {

    const existing = await QRManualCode.findOne({
      tokenHash
    }).lean();

    if (existing) {
      return existing.code;
    }

    try {
      const doc = await QRManualCode.create({
        code: String(
          randomInt(0, 1000000)
        ).padStart(6, "0"),

        tokenHash,

        pass: pass._id
      });

      return doc.code;

    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }
    }
  }

  const error = new Error(
    "Manual code allocation temporarily unavailable. Retry later."
  );

  error.status = 503;

  throw error;
}

// INCLUDE MANUAL CODE IN QR PASS

export async function withManualCode(pass) {
  if (!pass) return null;

  const data =
    typeof pass.toObject === "function"
      ? pass.toObject()
      : { ...pass };

  return {
    ...data,

    manualCode: pass.isActive
      ? formatManualCode(
          await ensureManualCode(pass)
        )
      : null
  };
}

// DOWNLOAD OFFLINE REFERENCE

export async function referenceForPass(pass) {
  const manualCode = formatManualCode(
    await ensureManualCode(pass)
  );

  return {
    hash: fingerprint(pass.token),

    manualHash: fingerprint(manualCode),

    school: pass.school
  };
}

// FIND ACTIVE QR OR MANUAL PASS

export async function resolveActivePass(credential) {

  if (credential.kind === "qr") {
    return QRPass.findOne({
      token: credential.token,
      isActive: true

    }).populate(
      "school",
      "schoolName district"
    );
  }

  const reservation = await QRManualCode.findOne({
    code: credential.code
  }).lean();

  if (!reservation) {
    return null;
  }

  const pass = await QRPass.findOne({
    _id: reservation.pass,
    isActive: true

  }).populate(
    "school",
    "schoolName district"
  );

  if (
    !pass ||
    fingerprint(pass.token) !== reservation.tokenHash
  ) {
    return null;
  }

  return pass;
}
