const socket = io();
const startBtn = document.getElementById("startBtn");
const nicknameInput = document.getElementById("nickname");
const localVideo = document.getElementById("localVideo");
const remoteVideo = document.getElementById("remoteVideo");
const statusText = document.getElementById("status");
const videoContainer = document.getElementById("videoContainer");

let peerConnection;
let localStream;
let makingOffer = false;
let ignoreOffer = false;
let isPolite = false;
let pendingCandidates = [];

// STUN server config (use Google's public)
const config = {
 iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    {
      urls: "turn:relay1.expressturn.com:3478",
      username: "efree",
      credential: "turnserver"
    }
  ]
};

startBtn.addEventListener("click", () => {
  const nickname = nicknameInput.value.trim();
  if (!nickname) return alert("Please enter a nickname!");
  document.getElementById("nicknameBox").style.display = "none";
  videoContainer.style.display = "block";
  socket.emit("set-nickname", nickname);
});

socket.on("waiting", () => {
  statusText.textContent = "Waiting for a partner...";
});

socket.on("matched", async (partnerNickname) => {
  statusText.textContent = `Connected with ${partnerNickname}`;
  await startVideoChat();
});

socket.on("partner-disconnected", () => {
  statusText.textContent = "Partner disconnected. Refresh to find a new one.";
  if (peerConnection) peerConnection.close();
});

async function startVideoChat() {
  localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  localVideo.srcObject = localStream;

  peerConnection = new RTCPeerConnection(config);
  localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));

  peerConnection.ontrack = (event) => {
    remoteVideo.srcObject = event.streams[0];
  };

  peerConnection.onicecandidate = (event) => {
    if (event.candidate) socket.emit("ice-candidate", event.candidate);
  };

  peerConnection.onconnectionstatechange = () => {
    if (peerConnection.connectionState === "disconnected") {
      statusText.textContent = "Partner disconnected.";
    }
  };

  // Offer creation only from one side
  if (!isPolite) {
    makingOffer = true;
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);
    socket.emit("offer", offer);
    makingOffer = false;
  }
}

// Handle offer
socket.on("offer", async (offer) => {
  if (!peerConnection) {
    await startVideoChat();
    isPolite = true;
  }

  const readyForOffer = !makingOffer && (peerConnection.signalingState === "stable");
  const offerCollision = !readyForOffer;

  ignoreOffer = !isPolite && offerCollision;
  if (ignoreOffer) return;

  await peerConnection.setRemoteDescription(offer);
  const answer = await peerConnection.createAnswer();
  await peerConnection.setLocalDescription(answer);
  socket.emit("answer", answer);

  // Add any stored ICE candidates
  while (pendingCandidates.length) {
    const candidate = pendingCandidates.shift();
    await peerConnection.addIceCandidate(candidate);
  }
});

// Handle answer
socket.on("answer", async (answer) => {
  if (!peerConnection) return;
  await peerConnection.setRemoteDescription(answer);
  // Add any stored ICE candidates
  while (pendingCandidates.length) {
    const candidate = pendingCandidates.shift();
    await peerConnection.addIceCandidate(candidate);
  }
});

// Handle ICE
socket.on("ice-candidate", async (candidate) => {
  if (!peerConnection || !peerConnection.remoteDescription) {
    pendingCandidates.push(candidate);
  } else {
    try {
      await peerConnection.addIceCandidate(candidate);
    } catch (e) {
      console.error("Error adding ICE candidate:", e);
    }
  }
});
