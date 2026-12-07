import bcrypt from "bcryptjs";
import User from "../models/User.js";

const departments = ["registration", "event", "checkpoint"];

export async function listAdminAccounts(req, res) {
  const accounts = await User.find({
    role: "admin",
    adminType: { $in: departments }
  })
    .select("name email adminType isActive createdAt")
    .sort({ adminType: 1 });

  res.json({ accounts });
}

export async function saveAdminAccount(req, res) {
  try {
    const { adminType } = req.params;
    const { name, email, password } = req.body;

    if (!departments.includes(adminType)) {
      return res.status(400).json({
        message: "Invalid department."
      });
    }

    if (!name?.trim() || !email?.trim()) {
      return res.status(400).json({
        message: "Name and email are required."
      });
    }

    if (password && password.length < 8) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const emailOwner = await User.findOne({
      email: normalizedEmail
    });

    const existingDepartmentAccount = await User.findOne({
      role: "admin",
      adminType
    });

    if (
      emailOwner &&
      (!existingDepartmentAccount ||
        !emailOwner._id.equals(existingDepartmentAccount._id))
    ) {
      return res.status(409).json({
        message: "That email address is already being used."
      });
    }

    const update = {
      name: name.trim(),
      email: normalizedEmail,
      role: "admin",
      adminType,
      isActive: true
    };

    if (password) {
      update.passwordHash = await bcrypt.hash(password, 12);
    } else if (!existingDepartmentAccount) {
      return res.status(400).json({
        message: "A password is required when creating an account."
      });
    }

    const account = existingDepartmentAccount
      ? await User.findByIdAndUpdate(
          existingDepartmentAccount._id,
          { $set: update },
          { new: true, runValidators: true }
        ).select("name email adminType isActive")
      : await User.create(update);

    res.json({
      message: "Department account saved successfully.",
      account: {
        id: account._id,
        name: account.name,
        email: account.email,
        adminType: account.adminType,
        isActive: account.isActive
      }
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Could not save department account."
    });
  }
}