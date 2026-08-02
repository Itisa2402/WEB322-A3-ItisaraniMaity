/********************************************************************************
 * WEB322 – Assignment 03
 *
 * I declare that this assignment is my own work in accordance with Seneca's
 * Academic Integrity Policy:
 *
 * https://www.senecapolytechnic.ca/about/policies/academic-integrity-policy.html
 *
 * Name: Itisarani Maity
 * Student ID: 170077234
 * Date: 2026-08-04
 *
 ********************************************************************************/

require("dotenv").config();

const express = require("express");
const path = require("path");
const bcrypt = require("bcrypt");
const clientSessions = require("client-sessions");

const User = require("./models/User");
const Task = require("./models/Task");
const ensureAuthenticated = require("./middleware/auth");

const {
  sequelize,
  connectMongoDB,
  connectPostgreSQL,
} = require("./config/database");

const app = express();
const PORT = process.env.PORT || 8080;

// Vercel runs the application behind a secure reverse proxy.
app.set("trust proxy", 1);

// client-sessions specifically checks req.connection.proxySecure.
app.use((req, res, next) => {
  const forwardedProto = req.headers["x-forwarded-proto"];

  const isSecureRequest =
    req.secure ||
    (typeof forwardedProto === "string" &&
      forwardedProto.split(",")[0].trim() === "https");

  if (isSecureRequest && req.connection) {
    req.connection.proxySecure = true;
  }

  next();
});

// EJS configuration
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Static files and form handling
app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(
  clientSessions({
    cookieName: "session",
    secret: process.env.SESSION_SECRET,
    duration: 30 * 60 * 1000,
    activeDuration: 5 * 60 * 1000,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    },
  })
);

// Make logged-in user available inside all EJS pages
app.use((req, res, next) => {
  res.locals.user = req.session?.user || null;
  next();
});

/* =========================================================
   HOME
========================================================= */

app.get("/", (req, res) => {
  if (req.session?.user) {
    return res.redirect("/dashboard");
  }

  res.render("home", {
    title: "Task Manager",
  });
});

/* =========================================================
   REGISTRATION
========================================================= */

app.get("/register", (req, res) => {
  if (req.session?.user) {
    return res.redirect("/dashboard");
  }

  res.render("register", {
    title: "Register",
    error: null,
    formData: {},
  });
});

app.post("/register", async (req, res) => {
  try {
    let { username, email, password, confirmPassword } = req.body;

    username = username ? username.trim() : "";
    email = email ? email.trim().toLowerCase() : "";

    const formData = {
      username,
      email,
    };

    if (!username || !email || !password || !confirmPassword) {
      return res.status(400).render("register", {
        title: "Register",
        error: "Please complete all required fields.",
        formData,
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).render("register", {
        title: "Register",
        error: "The passwords do not match.",
        formData,
      });
    }

    if (password.length < 6) {
      return res.status(400).render("register", {
        title: "Register",
        error: "Password must contain at least 6 characters.",
        formData,
      });
    }

    const existingUser = await User.findOne({
      $or: [{ username }, { email }],
    });

    if (existingUser) {
      return res.status(400).render("register", {
        title: "Register",
        error: "That username or email is already registered.",
        formData,
      });
    }

    // Assignment requires at least 10 bcrypt salt rounds
    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      username,
      email,
      password: hashedPassword,
    });

    res.redirect("/login?registered=true");
  } catch (error) {
    console.error("Registration error:", error);

    let message = "Registration failed. Please try again.";

    if (error.code === 11000) {
      message = "That username or email is already registered.";
    }

    res.status(500).render("register", {
      title: "Register",
      error: message,
      formData: {
        username: req.body.username || "",
        email: req.body.email || "",
      },
    });
  }
});

/* =========================================================
   LOGIN AND LOGOUT
========================================================= */

app.get("/login", (req, res) => {
  if (req.session?.user) {
    return res.redirect("/dashboard");
  }

  res.render("login", {
    title: "Login",
    error: null,
    success:
      req.query.registered === "true"
        ? "Registration successful. You can now log in."
        : null,
    formData: {},
  });
});

app.post("/login", async (req, res) => {
  try {
    let { email, password } = req.body;

    email = email ? email.trim().toLowerCase() : "";

    const formData = { email };

    if (!email || !password) {
      return res.status(400).render("login", {
        title: "Login",
        error: "Please enter your email and password.",
        success: null,
        formData,
      });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(401).render("login", {
        title: "Login",
        error: "Incorrect email or password.",
        success: null,
        formData,
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).render("login", {
        title: "Login",
        error: "Incorrect email or password.",
        success: null,
        formData,
      });
    }

    req.session.user = {
      id: user._id.toString(),
      username: user.username,
      email: user.email,
    };

    res.redirect("/dashboard");
  } catch (error) {
    console.error("Login error:", error);

    res.status(500).render("login", {
      title: "Login",
      error: "Login failed. Please try again.",
      success: null,
      formData: {
        email: req.body.email || "",
      },
    });
  }
});

app.get("/logout", (req, res) => {
  req.session.reset();
  res.redirect("/login");
});

/* =========================================================
   DASHBOARD
========================================================= */

app.get("/dashboard", ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.session.user.id;

    const [totalTasks, pendingTasks, completedTasks] =
      await Promise.all([
        Task.count({
          where: { userId },
        }),

        Task.count({
          where: {
            userId,
            status: "pending",
          },
        }),

        Task.count({
          where: {
            userId,
            status: "completed",
          },
        }),
      ]);

    res.render("dashboard", {
      title: "Dashboard",
      totalTasks,
      pendingTasks,
      completedTasks,
    });
  } catch (error) {
    console.error("Dashboard error:", error);

    res.status(500).send("Unable to load the dashboard.");
  }
});

/* =========================================================
   DISPLAY ALL TASKS
========================================================= */

app.get("/tasks", ensureAuthenticated, async (req, res) => {
  try {
    const tasks = await Task.findAll({
      where: {
        userId: req.session.user.id,
      },
      order: [["createdAt", "DESC"]],
    });

    res.render("tasks", {
      title: "My Tasks",
      tasks,
    });
  } catch (error) {
    console.error("Task list error:", error);

    res.status(500).send("Unable to load tasks.");
  }
});

/* =========================================================
   ADD TASK
========================================================= */

app.get("/tasks/add", ensureAuthenticated, (req, res) => {
  res.render("add-task", {
    title: "Add Task",
    error: null,
    formData: {},
  });
});

app.post("/tasks/add", ensureAuthenticated, async (req, res) => {
  try {
    let { title, description, dueDate, status } = req.body;

    title = title ? title.trim() : "";
    description = description ? description.trim() : "";
    status = status === "completed" ? "completed" : "pending";

    const formData = {
      title,
      description,
      dueDate,
      status,
    };

    if (!title) {
      return res.status(400).render("add-task", {
        title: "Add Task",
        error: "Task title is required.",
        formData,
      });
    }

    await Task.create({
      title,
      description: description || null,
      dueDate: dueDate || null,
      status,
      userId: req.session.user.id,
    });

    res.redirect("/tasks");
  } catch (error) {
    console.error("Add task error:", error);

    res.status(500).render("add-task", {
      title: "Add Task",
      error: "The task could not be created.",
      formData: req.body,
    });
  }
});

/* =========================================================
   EDIT TASK
========================================================= */

app.get(
  "/tasks/edit/:id",
  ensureAuthenticated,
  async (req, res) => {
    try {
      const task = await Task.findOne({
        where: {
          id: req.params.id,
          userId: req.session.user.id,
        },
      });

      if (!task) {
        return res.status(404).render("404", {
          title: "Task Not Found",
          message: "The requested task could not be found.",
        });
      }

      let formattedDueDate = "";

      if (task.dueDate) {
        formattedDueDate = new Date(task.dueDate)
          .toISOString()
          .split("T")[0];
      }

      res.render("edit-task", {
        title: "Edit Task",
        error: null,
        task,
        formattedDueDate,
      });
    } catch (error) {
      console.error("Edit task page error:", error);

      res.status(500).send("Unable to load the task.");
    }
  }
);

app.post(
  "/tasks/edit/:id",
  ensureAuthenticated,
  async (req, res) => {
    try {
      let { title, description, dueDate, status } = req.body;

      title = title ? title.trim() : "";
      description = description ? description.trim() : "";
      status = status === "completed" ? "completed" : "pending";

      const task = await Task.findOne({
        where: {
          id: req.params.id,
          userId: req.session.user.id,
        },
      });

      if (!task) {
        return res.status(404).render("404", {
          title: "Task Not Found",
          message: "The requested task could not be found.",
        });
      }

      if (!title) {
        return res.status(400).render("edit-task", {
          title: "Edit Task",
          error: "Task title is required.",
          task: {
            ...task.toJSON(),
            title,
            description,
            status,
          },
          formattedDueDate: dueDate || "",
        });
      }

      await task.update({
        title,
        description: description || null,
        dueDate: dueDate || null,
        status,
      });

      res.redirect("/tasks");
    } catch (error) {
      console.error("Update task error:", error);

      res.status(500).send("Unable to update the task.");
    }
  }
);

/* =========================================================
   DELETE TASK
========================================================= */

app.post(
  "/tasks/delete/:id",
  ensureAuthenticated,
  async (req, res) => {
    try {
      await Task.destroy({
        where: {
          id: req.params.id,
          userId: req.session.user.id,
        },
      });

      res.redirect("/tasks");
    } catch (error) {
      console.error("Delete task error:", error);

      res.status(500).send("Unable to delete the task.");
    }
  }
);

/* =========================================================
   CHANGE TASK STATUS
========================================================= */

app.post(
  "/tasks/status/:id",
  ensureAuthenticated,
  async (req, res) => {
    try {
      const task = await Task.findOne({
        where: {
          id: req.params.id,
          userId: req.session.user.id,
        },
      });

      if (!task) {
        return res.status(404).render("404", {
          title: "Task Not Found",
          message: "The requested task could not be found.",
        });
      }

      task.status =
        task.status === "completed" ? "pending" : "completed";

      await task.save();

      res.redirect("/tasks");
    } catch (error) {
      console.error("Status update error:", error);

      res.status(500).send("Unable to update the task status.");
    }
  }
);

/* =========================================================
   404 PAGE
========================================================= */

app.use((req, res) => {
  res.status(404).render("404", {
    title: "Page Not Found",
    message: "The page you requested does not exist.",
  });
});

/* =========================================================
   START APPLICATION
========================================================= */

async function startServer() {
  try {
    await connectMongoDB();
    await connectPostgreSQL();
    await sequelize.sync();

    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Application startup failed:", error);
    process.exit(1);
  }
}

startServer();

module.exports = app;