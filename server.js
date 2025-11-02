const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

let waitingUser = null;

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.on("set-nickname", (nickname) => {
    socket.nickname = nickname;
    console.log("Nickname set:", nickname);

    if (waitingUser) {
      const partner = waitingUser;
      waitingUser = null;

      socket.partner = partner;
      partner.partner = socket;

      socket.emit("matched", partner.nickname || "Stranger");
      partner.emit("matched", socket.nickname || "Stranger");
    } else {
      waitingUser = socket;
      socket.emit("waiting");
    }
  });

  socket.on("offer", (offer) => {
    if (socket.partner) socket.partner.emit("offer", offer);
  });

  socket.on("answer", (answer) => {
    if (socket.partner) socket.partner.emit("answer", answer);
  });

  socket.on("ice-candidate", (candidate) => {
    if (socket.partner) socket.partner.emit("ice-candidate", candidate);
  });

  socket.on("disconnect", () => {
    console.log("Disconnected:", socket.id);
    if (socket.partner) socket.partner.emit("partner-disconnected");
    if (waitingUser === socket) waitingUser = null;
  });
});

server.listen(3000, () => console.log("✅ Server running at http://localhost:3000"));
