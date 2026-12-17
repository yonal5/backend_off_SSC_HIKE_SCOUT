import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import ScoutProfile from "../models/ScoutProfile.js";

const DEFAULT_AVATAR = "/school-logo.png";
const ADMIN_TYPES = ["main", "registration", "event", "checkpoint"];

function createToken(user) {
  if (!process.env.JWT_SECRET?.trim()) {
    const error = new Error("JWT_SECRET is not configured.");
    error.code = "JWT_SECRET_MISSING";
    throw error;
  }

  return jwt.sign(
    { id: user._id },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    adminType: user.adminType || null,
    avatarUrl: user.avatarUrl || DEFAULT_AVATAR
  };
}

// Log diagnostic information without logging passwords, tokens,
// email addresses, database connection strings or other submitted values.
function logAuthError(operation, stage, error) {
  console.error(`[auth/${operation}] failed at ${stage}`, {
    name: error?.name,
    code: error?.code,
    keyPattern: error?.keyPattern,
    validationFields: Object.entries(error?.errors || {}).map(
      ([field, detail]) => ({ field, kind: detail?.kind })
    )
  });
}

function duplicateEmailError() {
  const error = new Error("Email already registered.");
  error.code = "EMAIL_EXISTS";
  return error;
}

export async function register(req, res) {
  let stage = "validation";

  try {
    const { schoolName, email, password } = req.body || {};

    if (
      typeof schoolName !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        message: "School name, email and password are required."
      });
    }

    const name = schoolName.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!name || name.length > 100) {
      return res.status(400).json({
        message: "School name must contain 1 to 100 characters."
      });
    }

    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      return res.status(400).json({
        message: "Enter a valid email address."
      });
    }

    if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({
        message: "Password must be at least 8 characters and no more than 72 bytes."
      });
    }

    stage = "configuration";
    if (!process.env.JWT_SECRET?.trim()) {
      const error = new Error("JWT_SECRET is not configured.");
      error.code = "JWT_SECRET_MISSING";
      throw error;
    }

    // Keep an existing account intact, including one created before
    // a previous registration failed.
    stage = "email lookup";
    if (await User.exists({ email: normalizedEmail })) {
      return res.status(409).json({
        message: "This email is already registered. Please sign in or contact an administrator."
      });
    }

    stage = "password hashing";
    const passwordHash = await bcrypt.hash(password, 12);

    // User and ScoutProfile are both created atomically.
    // MongoDB Atlas or another replica-set/sharded deployment is required.
    // An error in either write (or token generation) aborts the transaction.
    stage = "transaction";
    const result = await User.db.transaction(async session => {
      stage = "transaction email lookup";

      if (await User.exists({ email: normalizedEmail }).session(session)) {
        throw duplicateEmailError();
      }

      stage = "user creation";
      const [user] = await User.create(
        [{
          name,
          email: normalizedEmail,
          passwordHash,
          role: "client",
          adminType: null,
          avatarUrl: DEFAULT_AVATAR,
          isActive: true
        }],
        { session }
      );

      stage = "school profile creation";
      await ScoutProfile.create(
        [{ user: user._id, schoolName: name }],
        { session }
      );

      stage = "token creation";
      const response = {
        token: createToken(user),
        user: publicUser(user)
      };

      stage = "transaction commit";
      return response;
    });

    return res.status(201).json(result);

  } catch (error) {
    logAuthError("register", stage, error);

    // The unique email index is still required to prevent concurrent
    // requests from registering the same email.
    if (
      error?.code === "EMAIL_EXISTS" ||
      (error?.code === 11000 && error?.keyPattern?.email)
    ) {
      return res.status(409).json({
        message: "This email is already registered. Please sign in or contact an administrator."
      });
    }

    // Do not expose database error details to unauthenticated visitors.
    // Render logs identify the stage and relevant MongoDB error code.
    return res.status(500).json({
      message: "Could not create school account. Please try again or contact an administrator."
    });
  }
}

export async function login(req, res) {
  let stage = "validation";

  try {
    const {
      email,
      password,
      loginMode,
      requestedDepartment
    } = req.body || {};

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        message: "Email and password are required."
      });
    }

    stage = "account lookup";
    const user = await User.findOne({
      email: email.trim().toLowerCase()
    });

    stage = "password verification";
    if (
      !user ||
      user.isActive === false ||
      !(await bcrypt.compare(password, user.passwordHash))
    ) {
      return res.status(401).json({
        message: "Email or password is incorrect."
      });
    }

    // Preserve the existing application policy: both school and
    // admin accounts can authenticate via the normal login.
    if (
      (loginMode === "admin" || loginMode === "school") &&
      user.role !== "admin" &&
      user.role !== "client"
    ) {
      return res.status(403).json({
        message: "This account cannot log in."
      });
    }

    if (user.role === "admin") {
      if (!ADMIN_TYPES.includes(user.adminType)) {
        return res.status(403).json({
          message: "Administrator department is not configured."
        });
      }

      if (
        requestedDepartment &&
        user.adminType !== "main" &&
        user.adminType !== requestedDepartment
      ) {
        return res.status(403).json({
          message: `This account belongs to the ${user.adminType} department.`
        });
      }
    }

    stage = "token creation";
    return res.json({
      token: createToken(user),
      user: publicUser(user)
    });

  } catch (error) {
    logAuthError("login", stage, error);

    return res.status(500).json({
      message: "Login failed."
    });
  }
}

export async function me(req, res) {
  if (!req.user) {
    return res.status(401).json({
      message: "Authentication required."
    });
  }

  return res.json({
    user: publicUser(req.user)
  });
}
