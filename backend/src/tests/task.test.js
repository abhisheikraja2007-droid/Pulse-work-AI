import express from "express";
import mongoose from "mongoose";
import tasksRouter from "../routes/tasks.js";
import requireAuth from "../middlewares/auth.js";
import { describe, test, expect, beforeAll, afterAll } from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import jwt from "jsonwebtoken";
import Map from "../models/wsUserMap.js";

const app = new express();
app.use(express.json());
app.use("/api/tasks", requireAuth, tasksRouter);
describe("Test task based API calls/paths", () => {
    let server;
    let mongoServer;
    let baseUrl;
    let token;
    let userId;
    let workspaceId;

    beforeAll(async () => {
        mongoServer = await MongoMemoryServer.create();
        await mongoose.connect(mongoServer.getUri());
        userId = new mongoose.Types.ObjectId().toString();
        workspaceId = new mongoose.Types.ObjectId().toString();
        await Map.create({ userId, workspaceId });
        token = jwt.sign(
            { userId, role: "user" },
            "some-random-long-string",
            { expiresIn: "1h" }
        );
        await new Promise((resolve) => {
            server = app.listen(0, () => {
                const { port } = server.address();
                baseUrl = `http://127.0.0.1:${port}/api/tasks`;
                resolve();
            });
        });
    }, 60000);

    afterAll(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await mongoose.disconnect();
        if (mongoServer) {
            await mongoServer.stop();
        }
    });

    test("GET /api/tasks without token returns 401", async () => {
        const res = await fetch(baseUrl);
        expect(res.status).toBe(401);
    });

    test("GET /api/tasks/:id with invalid ObjectId returns 400", async () => {
        const res = await fetch(`${baseUrl}/invalid-id`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        expect(res.status).toBe(400);
    });

    test("POST /api/tasks with short title returns 400", async () => {
        const res = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                title: "ab",
                owner: "Tester",
                workspaceId: new mongoose.Types.ObjectId().toString()
            })
        });
        expect(res.status).toBe(400);
    });

    test("POST /api/tasks without owner returns 400", async () => {
        const res = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                title: "Valid Task Title",
                workspaceId: new mongoose.Types.ObjectId().toString()
            })
        });
        expect(res.status).toBe(400);
    });

    test("POST /api/tasks with invalid workspaceId returns 400", async () => {
        const res = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                title: "Valid Task Title",
                owner: "Tester",
                workspaceId: "not-an-object-id"
            })
        });
        expect(res.status).toBe(400);
    });

    test("POST /api/tasks with invalid status returns 400", async () => {
        const res = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                title: "Valid Task Title",
                owner: "Tester",
                workspaceId: new mongoose.Types.ObjectId().toString(),
                status: "InvalidStatus"
            })
        });
        expect(res.status).toBe(400);
    });

    test("POST /api/tasks creates a task and GET /api/tasks returns it", async () => {
        const createRes = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
                title: "In-Memory Task",
                owner: "Tester",
                workspaceId
            })
        });
        expect(createRes.status).toBe(201);
        const created = await createRes.json();
        expect(created.title).toBe("In-Memory Task");

        const listRes = await fetch(`${baseUrl}?workspaceId=${workspaceId}`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        expect(listRes.status).toBe(200);
        const tasks = await listRes.json();
        expect(tasks.some((t) => t._id === created._id)).toBe(true);
    });
});