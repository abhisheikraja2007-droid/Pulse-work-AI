import express from "express";
import cluster from "cluster";
import os from "os";
import taskRouter from './routes/tasks.js'
import userRouter from "./routes/users.js";
import authRouter from "./routes/auth.js"
import workSpaceRouter from "./routes/Workspace.js";
import cors from "cors"
import mongoose from "mongoose"
import requireAuth from "./middlewares/auth.js";
import aiRouter from "./routes/ai.js"
import aiRateLimiter from "./middlewares/rateLimit.js";
import http from "http"
import { Server } from "socket.io"
import jwt from "jsonwebtoken"
import Map from "./models/wsUserMap.js"
import socketAuth from "./sockets/socketAuth.js";
import socketHandler from "./sockets/socketHandler.js";
import workspaceHanlder from "./sockets/workspaceHanlder.js";
import logger from "./config/logger.js"
import morganMiddleware from "./config/morgan.js"

const app = express();
const server = http.createServer(app)

const io = new Server(server, {
    cors: {
        origin: process.env.FRONTEND_URL || "http://localhost:5173",
        methods: ["GET", "POST"],
    },
})

io.use(socketAuth)
const socketActions = socketHandler(io);
const workspaceActions = workspaceHanlder(io);
app.set("socketHandler", socketActions);
app.set("workspaceHandler", workspaceActions);
app.set("io", io);

app.use(cors())
app.use(express.json())
app.use(morganMiddleware)

//Middleware

app.use((req, res, next) => {
    console.log("Recieved Request:", req.method, req.path);
    next();// if we dont add next() then the request is always in pending status,it must be present inside a middleware
})


app.get("/api/health", (req, res) => {
    res.json({
        application: "PulseWorks AI",
        status: "running"
    });
});


app.use('/api/tasks', requireAuth, taskRouter);
app.use("/api/users", userRouter);
app.use("/api/auth", authRouter);
app.use("/api/ai", requireAuth, aiRateLimiter, aiRouter);
app.use("/api/workspace", requireAuth, workSpaceRouter)

app.get("/", (req, res) => {
    res.json({
        Name: "Arun",
    });
});

// app.listen(3000, () =>{
//     console.log("API running at http://localhost:3000");
// })


if (cluster.isPrimary) {
    const numCPUs = process.env.NODE_ENV === "production" ? os.cpus().length : 1;
    console.log(`Primary ${process.pid} is running. Forking ${numCPUs} workers...`);
    for (let i = 0; i < numCPUs; i++) {
        cluster.fork();
    }
    cluster.on("exit", (worker) => {
        console.log(`Worker ${worker.process.pid} died. Restarting...`);
        cluster.fork();
    });
} else {
    const PORT = process.env.PORT || 3000;
    mongoose.connect(process.env.MONGO_URL).then(() => {
        console.log(`Worker ${process.pid} connected to MongoDB`);
        server.listen(PORT, () => {
            console.log(`Worker ${process.pid} running API at http://localhost:${PORT}`);
        });
    }).catch((error) => {
        console.error("Could not start the application:", error.message);
        process.exit(1);
    });
}
