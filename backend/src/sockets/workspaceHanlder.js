import Map from "../models/wsUserMap.js";

const workspaceHanlder = (io) => {
  const ensureMembership = async (userId, workspaceId) => {
    const membership = await Map.exists({ userId, workspaceId });
    if (!membership) {
      throw new Error("User is not mapped to the workspace.");
    }
  };

  const joinRoom = async (userId, workspaceId) => {
    await ensureMembership(userId, workspaceId);
    await io.in(`user:${userId}`).socketsJoin(`workspace:${workspaceId}`);
  };

  const leaveRoom = async (userId, workspaceId) => {
    await ensureMembership(userId, workspaceId);
    await io.in(`user:${userId}`).socketsLeave(`workspace:${workspaceId}`);
  };

  const broadCastEvent = (workspaceId, eventType, metaData) => {
    io.to(`workspace:${workspaceId}`).emit(eventType, metaData);
  };

  return {
    joinRoom,
    leaveRoom,
    broadCastEvent,
  };
};

export default workspaceHanlder;