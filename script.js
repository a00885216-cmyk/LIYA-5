const video = document.getElementById("camera");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const shutter = document.getElementById("shutter");

const resultCard = document.querySelector(".result-card");
const resultTitle = resultCard.querySelector("h2");
const resultSubtitle = resultCard.querySelector(".subtitle");

let frozen = false;
let frozenImageBlob = null;

// Start BACK camera
navigator.mediaDevices.getUserMedia({
  video: { facingMode: "environment" },
  audio: false
}).then(stream => {
  video.srcObject = stream;
});

// Match canvas to video
video.addEventListener("loadedmetadata", () => {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
});

// ------------------
// Helper functions
// ------------------
function setResultImage(blob) {
  const url = URL.createObjectURL(blob);
  resultCard.style.backgroundImage = `url(${url})`;
  resultCard.style.backgroundSize = "cover";
  resultCard.style.backgroundPosition = "center";
  resultCard.style.backgroundRepeat = "no-repeat";
}

function resetResultImage() {
  resultCard.style.backgroundImage = "none";
}

// ------------------
// Shutter button logic
// ------------------
shutter.addEventListener("click", () => {
  if (!frozen) {
    freezeAndScan();
  } else {
    unfreezeCamera();
  }
});

// ------------------
// STEP 1: Freeze frame + scan
// ------------------
async function freezeAndScan() {
  frozen = true;

  // Freeze frame
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  frozenImageBlob = await new Promise(resolve =>
    canvas.toBlob(resolve, "image/jpeg")
  );

  // Show frozen image as background
  setResultImage(frozenImageBlob);

  // UI feedback
  resultTitle.innerText = "SCANNING...";
  resultSubtitle.innerText = "Analyzing image...";
  resultCard.style.backgroundColor = "#1e1e1e";

  // Send to Roboflow
  const response = await fetch(
    "https://detect.roboflow.com/liya-y6tnm/11?api_key=6JUDsfKEWcpncQBxqbfY&confidence=0.2",
    {
      method: "POST",
      body: frozenImageBlob
    }
  );

  const data = await response.json();
  const predictions = data.predictions || [];

  const algaeDetected = predictions.some(p =>
    p.confidence >= 0.25 &&
    (
      p.class.toLowerCase().includes("algal") ||
      p.class.toLowerCase().includes("algae") ||
      p.class.toLowerCase().includes("hab")
    )
  );

  if (!algaeDetected) {
    // 🟢 SAFE
    resultTitle.innerText = "SAFE";
    resultSubtitle.innerText = "No harmful algal bloom detected.";
    resultCard.style.backgroundColor = "#1f8f4a"; // green
    resultCard.classList.remove("contaminated");
    return;
  }

  // 🔴 CONTAMINATED
  resultTitle.innerText = "CONTAMINATED";
  resultSubtitle.innerText = "Harmful algal bloom detected.";
  resultCard.style.backgroundColor = "#8f1f1f"; // red
  resultCard.classList.add("contaminated");

  // Draw bounding boxes on frozen image
  ctx.lineWidth = 3;
  ctx.strokeStyle = "red";
  ctx.fillStyle = "red";
  ctx.font = "16px Arial";

  predictions.forEach(p => {
    if (p.confidence < 0.25) return;

    const x = p.x - p.width / 2;
    const y = p.y - p.height / 2;

    ctx.strokeRect(x, y, p.width, p.height);
    ctx.fillText(
      `${p.class} ${(p.confidence * 100).toFixed(1)}%`,
      x,
      y - 6
    );
  });
}

// ------------------
// STEP 2: Unfreeze → live camera again
// ------------------
function unfreezeCamera() {
  frozen = false;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  resultTitle.innerText = "READY";
  resultSubtitle.innerText = "Press shutter to scan";
  resultCard.style.backgroundColor = "#1e1e1e";
  resultCard.classList.remove("contaminated");

  resetResultImage();
}
