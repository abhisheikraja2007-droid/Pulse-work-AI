import { io } from "socket.io-client";

const socket = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:3000", {
  autoConnect: false,
});

export function connectSocket() {
  socket.auth = { token: localStorage.getItem("token") };
  socket.connect();
}

export { socket };