import Map from "../models/wsUserMap.js";

const socketHandler = (io)=>{
    io.on("connection",(socket)=>{
    const userId = socket.user.userId;
    socket.join(`user:${userId}`)

    socket.on("workspace:join", async (workspaceId, acknowledge) => {
        const reply = typeof acknowledge === "function" ? acknowledge : () => {}
        if (typeof workspaceId !== "string") {
            return reply({ ok: false, message: "Invalid workspace ID." })
        }
        try {
            const isMember = await Map.exists({
                workspaceId,
                userId: socket.user.userId,
            })
            if (!isMember) {
                return reply({ ok: false, message: "Workspace access denied." })
            }

            for (const room of socket.rooms) {
                if (room.startsWith("workspace:")) {
                    await socket.leave(room)
                }
            }
            await socket.join(`workspace:${workspaceId}`)
            return reply({ ok: true })
        } catch (error) {
            console.error("Could not join workspace socket room:", error.message)
            return reply({ ok: false, message: "Unable to join workspace updates." })
        }
    })
})

    return {
        emitToWorkspace(workspaceId, event, payload) {
            io.to(`workspace:${workspaceId}`).emit(event, payload);
        },
        emitToUser(userId, event, payload) {
            io.to(`user:${userId}`).emit(event, payload);
        },
    };
}

export default socketHandler