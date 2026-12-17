import { Router } from "express";

import {
  protect,
  allowAdminTypes,
  mainAdminOnly,
  adminOnly
} from "../middleware/auth.js";

import ScoutProfile from "../models/ScoutProfile.js";
import Participant from "../models/Participant.js";
import ScoutRecord from "../models/ScoutRecord.js";

import {
  Phase2Settings,
  ScheduleEntry,
  DutyEntry
} from "../models/Phase2.js";

import {
  clean,
  isId,
  dateValue,
  registrationState,
  checklist,
  validWindow
} from "../services/phase2Rules.js";

const router = Router();

// ========================================
// ASYNC ERROR HANDLER — FIXED
// ========================================

const run = fn => (req, res, next) => {
  return Promise.resolve()
    .then(() => fn(req, res, next))
    .catch(next);
};

// ========================================
// REGISTRATION SETTINGS
// ========================================

const readSettings = async () => {
  return (
    await Phase2Settings.findById("event").lean()
  ) || {
    registrationOpen: true,
    deadline: null,
    eventDate: null,
    message: ""
  };
};

const invalid = (res, message) => {
  return res.status(400).json({ message });
};

// ========================================
// REGISTRATION MIDDLEWARE — FIXED
// ========================================

export const requireRegistrationOpen = run(
  async (req, res, next) => {

    const settings = await readSettings();
    const state = registrationState(settings);

    if (!state.open) {
      return res.status(403).json({
        message:
          "New school registration is closed. Existing accounts can still sign in."
      });
    }

    return next();
  }
);

// ========================================
// CACHE CONTROL
// ========================================

router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// ========================================
// PUBLIC SETTINGS
// ========================================

router.get(
  "/public-settings",
  run(async (_req, res) => {

    const settings = await readSettings();

    return res.json(
      registrationState(settings)
    );

  })
);

// ========================================
// PROTECTED ROUTES
// ========================================

router.use(protect);

// ========================================
// GET ADMIN SETTINGS
// ========================================

router.get(
  "/settings",
  mainAdminOnly,

  run(async (_req, res) => {

    return res.json({
      settings: await readSettings()
    });

  })
);

// ========================================
// UPDATE ADMIN SETTINGS
// ========================================

router.put(
  "/settings",
  mainAdminOnly,

  run(async (req, res) => {

    const b = req.body || {};

    const deadline =
      b.deadline === null
        ? null
        : dateValue(b.deadline);

    const eventDate =
      b.eventDate === null
        ? null
        : dateValue(b.eventDate);

    if (
      typeof b.registrationOpen !== "boolean" ||
      (b.deadline !== null && !deadline) ||
      (b.eventDate !== null && !eventDate) ||
      typeof b.message !== "string" ||
      b.message.length > 500
    ) {
      return invalid(
        res,
        "Invalid registration settings or dates."
      );
    }

    const settings =
      await Phase2Settings.findOneAndUpdate(
        {
          _id: "event"
        },
        {
          $set: {
            registrationOpen: b.registrationOpen,
            deadline,
            eventDate,
            message: clean(b.message, 500),
            updatedBy: req.user._id
          }
        },
        {
          upsert: true,
          new: true,
          runValidators: true
        }
      );

    return res.json({ settings });

  })
);

// ========================================
// REGISTRATION ADMIN PERMISSIONS
// ========================================

const regAdmin =
  allowAdminTypes("registration");

const profileFields = [
  "schoolName",
  "schoolAddress",
  "district",
  "schoolPhone",
  "scoutGroup",
  "participantCount",
  "applicationDocuments",
  "status"
].join(" ");

// ========================================
// SCHOOL CHECKLIST DETAILS
// ========================================

async function details(profiles) {

  const ids = profiles.map(
    profile => profile._id
  );

  const [people, records] =
    await Promise.all([

      Participant.find({
        school: { $in: ids }
      })
        .select(
          "school fullName age gender scoutRank reviewStatus eligibilityStatus"
        )
        .sort({ createdAt: 1 })
        .lean(),

      ScoutRecord.find({
        school: { $in: ids }
      })
        .select("school participant category")
        .lean()

    ]);

  const groups = new Map(
    ids.map(id => [
      String(id),
      {
        people: [],
        records: []
      }
    ])
  );

  people.forEach(person => {

    groups
      .get(String(person.school))
      ?.people.push(person);

  });

  records.forEach(record => {

    groups
      .get(String(record.school))
      ?.records.push(record);

  });

  return profiles.map(profile => {

    const group = groups.get(
      String(profile._id)
    );

    return {
      id: String(profile._id),
      schoolName: profile.schoolName,
      district: profile.district,
      status: profile.status,

      ...checklist(
        profile,
        group.people,
        group.records
      )
    };

  });
}

// ========================================
// SCHOOL DIRECTORY
// ========================================

router.get(
  "/schools",
  regAdmin,

  run(async (req, res) => {

    const page = Number(
      req.query.page || 1
    );

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 10000
    ) {
      return invalid(
        res,
        "Invalid page."
      );
    }

    const q = clean(
      req.query.q,
      100
    );

    const filter = q
      ? {
          schoolName: {
            $regex: q.replace(
              /[.*+?^${}()|[\]\\]/g,
              "\\$&"
            ),
            $options: "i"
          }
        }
      : {};

    const rows =
      await ScoutProfile.find(filter)
        .select(profileFields)
        .sort({
          schoolName: 1,
          _id: 1
        })
        .skip((page - 1) * 25)
        .limit(26)
        .lean();

    const data = await details(
      rows.slice(0, 25)
    );

    return res.json({

      schools: data.map(
        ({ scouts, ...rest }) => ({
          ...rest,
          scoutCount: scouts.length
        })
      ),

      hasMore: rows.length > 25

    });

  })
);

// ========================================
// INDIVIDUAL SCHOOL DETAILS
// ========================================

router.get(
  "/schools/:id",

  run(async (req, res) => {

    const { id } = req.params;

    let filter;

    if (
      req.user.role === "client" &&
      id === "me"
    ) {

      filter = {
        user: req.user._id
      };

    } else if (
      req.user.role === "admin" &&
      ["main", "registration"].includes(
        req.user.adminType
      ) &&
      isId(id)
    ) {

      filter = {
        _id: id
      };

    } else {

      return res.status(403).json({
        message: "School access denied."
      });

    }

    const profile =
      await ScoutProfile.findOne(filter)
        .select(profileFields)
        .lean();

    if (!profile) {
      return res.status(404).json({
        message: "School not found."
      });
    }

    const schools = await details([
      profile
    ]);

    return res.json({
      school: schools[0]
    });

  })
);

// ========================================
// EVENT SCHEDULE
// ========================================

router.get(
  "/schedule",

  run(async (_req, res) => {

    const entries =
      await ScheduleEntry.find()
        .select(
          "title venue start end status notes updatedAt"
        )
        .sort({
          start: 1,
          _id: 1
        })
        .limit(501)
        .lean();

    return res.json({
      entries: entries.slice(0, 500),
      truncated: entries.length > 500
    });

  })
);

// ========================================
// ADMIN DUTY SCHEDULE
// ========================================

router.get(
  "/duties",
  adminOnly,

  run(async (_req, res) => {

    const entries =
      await DutyEntry.find()
        .select(
          "staffName role location start end updatedAt"
        )
        .sort({
          start: 1,
          _id: 1
        })
        .limit(501)
        .lean();

    return res.json({
      entries: entries.slice(0, 500),
      truncated: entries.length > 500
    });

  })
);

// ========================================
// SCHEDULE DATA VALIDATION
// ========================================

const scheduleData = body => ({
  title: clean(body.title, 140),
  venue: clean(body.venue, 160),
  start: dateValue(body.start),
  end: dateValue(body.end),
  status: body.status,
  notes: clean(body.notes, 500)
});

// ========================================
// DUTY DATA VALIDATION
// ========================================

const dutyData = body => ({
  staffName: clean(body.staffName, 120),
  role: body.role,
  location: clean(body.location, 160),
  start: dateValue(body.start),
  end: dateValue(body.end)
});

// ========================================
// CREATE, UPDATE AND DELETE SYSTEM
// ========================================

function crud(
  path,
  Model,
  permission,
  parse,
  validate
) {

  const save = run(
    async (req, res) => {

      const data = parse(
        req.body || {}
      );

      if (
        !validWindow(
          data.start,
          data.end
        ) ||
        !validate(data)
      ) {

        return invalid(
          res,
          "Complete all required fields and choose an end time after the start."
        );

      }

      data.updatedBy = req.user._id;

      // UPDATE EXISTING ENTRY

      if (req.params.id) {

        if (!isId(req.params.id)) {
          return invalid(
            res,
            "Invalid ID."
          );
        }

        const entry =
          await Model.findByIdAndUpdate(
            req.params.id,
            {
              $set: data
            },
            {
              new: true,
              runValidators: true
            }
          );

        if (!entry) {
          return res.status(404).json({
            message: "Entry not found."
          });
        }

        return res.json({ entry });

      }

      // CHECK RECORD LIMIT

      if (
        await Model.countDocuments() >= 500
      ) {

        return res.status(409).json({
          message:
            "Maximum 500 entries. Remove unused entries first."
        });

      }

      // CREATE ENTRY

      const entry =
        await Model.create(data);

      return res.status(201).json({
        entry
      });

    }
  );

  // CREATE ROUTE

  router.post(
    path,
    permission,
    save
  );

  // UPDATE ROUTE

  router.put(
    path + "/:id",
    permission,
    save
  );

  // DELETE ROUTE

  router.delete(
    path + "/:id",
    permission,

    run(async (req, res) => {

      if (!isId(req.params.id)) {

        return invalid(
          res,
          "Invalid ID."
        );

      }

      const deleted =
        await Model.findByIdAndDelete(
          req.params.id
        );

      if (!deleted) {

        return res.status(404).json({
          message: "Entry not found."
        });

      }

      return res.json({
        ok: true
      });

    })
  );

}

// ========================================
// EVENT SCHEDULE MANAGEMENT
// ========================================

crud(
  "/schedule",
  ScheduleEntry,
  allowAdminTypes("event"),
  scheduleData,

  data =>
    Boolean(data.title) &&
    [
      "Scheduled",
      "Delayed",
      "In progress",
      "Completed",
      "Cancelled"
    ].includes(data.status)
);

// ========================================
// DUTY MANAGEMENT
// ========================================

crud(
  "/duties",
  DutyEntry,
  mainAdminOnly,
  dutyData,

  data =>
    Boolean(
      data.staffName &&
      data.location
    ) &&
    [
      "Registration",
      "Event",
      "Checkpoint",
      "First aid",
      "Support"
    ].includes(data.role)
);

// ========================================
// EXPORT ROUTER
// ========================================

export default router;
