
  import bcrypt from "bcryptjs";
  import jwt from "jsonwebtoken";
  import User from "../models/User.js";
  import ScoutProfile from "../models/ScoutProfile.js";

  function createToken(user) {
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
      adminType: user.adminType || null
    };
  }
function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    adminType: user.adminType || null
  };
}
  export async function register(req, res) {
    try {
      const { schoolName, email, password } = req.body;

      if (
        !schoolName?.trim() ||
        !email?.trim() ||
        !password ||
        password.length < 8
      ) {
        return res.status(400).json({
          message: "School name, email and password are required. Password must be at least 8 characters."
        });
      }

      const normalizedEmail = email.trim().toLowerCase();

      const existing = await User.findOne({
        email: normalizedEmail
      });

      if (existing) {
        return res.status(409).json({
          message: "This email is already registered."
        });
      }

      const user = await User.create({
        name: schoolName.trim(),
        email: normalizedEmail,
        passwordHash: await bcrypt.hash(password, 12),
        role: "client",
        adminType: null
      });

      await ScoutProfile.create({
        user: user._id,
        schoolName: schoolName.trim()
      });

      return res.status(201).json({
        token: createToken(user),
        user: publicUser(user)
      });
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        message: "Could not create school account."
      });
    }
  }


  
export async function login(req, res) {
  try {
    const {
      email,
      password,
      loginMode,
      requestedDepartment
    } = req.body;

    const user = await User.findOne({
      email: email?.trim().toLowerCase()
    });

    if (
      !user ||
      user.isActive === false ||
      !(await bcrypt.compare(password || "", user.passwordHash))
    ) {
      return res.status(401).json({
        message: "Email or password is incorrect."
      });
    }

    // Allow both members and administrators through normal login.
    if (loginMode === "admin" || loginMode === "school") {
      if (
        user.role !== "admin" &&
        user.role !== "client"
      ) {
        return res.status(403).json({
          message: "This account cannot log in."
        });
      }
    }

    if (user.role === "admin") {
      const validTypes = [
        "main",
        "registration",
        "event",
        "checkpoint"
      ];

      if (!validTypes.includes(user.adminType)) {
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

    return res.json({
      token: createToken(user),
      user: publicUser(user)
    });

  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Login failed."
    });
  }
}

export async function me(req, res) {
  return res.json({
    user: publicUser(req.user)
  });
}
