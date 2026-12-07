import jwt from "jsonwebtoken";
import User from "../models/User.js";

export async function protect(req, res, next) {
  try {
    const token = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : null;

    if (!token) {
      return res.status(401).json({
        message: "Please log in."
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id)
      .select("-passwordHash");

    if (!user || !user.isActive) {
      return res.status(401).json({
        message: "Account unavailable."
      });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({
      message: "Invalid or expired session."
    });
  }
}

export function adminOnly(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({
      message: "Admin access required."
    });
  }

  next();
}

// Main Admin automatically has access to every department.

export function adminOnly(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({
      message: "Admin access required."
    });
  }

  next();
}

export function allowAdminTypes(...allowedTypes) {
  return (req, res, next) => {
    if (req.user?.role !== "admin") {
      return res.status(403).json({
        message: "Admin access required."
      });
    }

    if (req.user.adminType === "main") {
      return next();
    }

    if (!allowedTypes.includes(req.user.adminType)) {
      return res.status(403).json({
        message: "You do not have permission to access this section."
      });
    }

    next();
  };
}

export function mainAdminOnly(req, res, next) {
  if (
    req.user?.role !== "admin" ||
    req.user?.adminType !== "main"
  ) {
    return res.status(403).json({
      message: "Main Administrator access required."
    });
  }

  next();
}

export function mainAdminOnly(req, res, next) {
  if (
    req.user?.role !== "admin" ||
    req.user?.adminType !== "main"
  ) {
    return res.status(403).json({
      message: "Main Administrator access required."
    });
  }

  next();
}