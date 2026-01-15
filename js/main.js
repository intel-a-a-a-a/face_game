/**
 * main.js
 * 포즈 인식과 게임 로직을 초기화하고 서로 연결하는 진입점
 */

// 전역 변수
let poseEngine;
let gameEngine;
let stabilizer;
let ctx;
let labelContainer;

async function init() {
  const startBtn = document.getElementById("startBtn");
  const stopBtn = document.getElementById("stopBtn");

  startBtn.disabled = true;

  try {
    // 1. PoseEngine 초기화
    poseEngine = new PoseEngine("./my_model/");
    const { maxPredictions, webcam } = await poseEngine.init({
      size: 200,
      flip: true
    });

    // 2. Stabilizer 초기화 (떨림 방지)
    stabilizer = new PredictionStabilizer({
      threshold: 0.8, // 80% 이상 확신할 때만 변경
      smoothingFrames: 5 // 5프레임 동안 안정화
    });

    // 3. GameEngine 초기화
    gameEngine = new GameEngine();
    // 캔버스 ID 'canvas' 대신 게임용 큰 캔버스를 쓸 수도 있지만, 
    // 현재 구조상 style.css에서 canvas 크기를 키우고 여기서도 맞게 설정해야 함.
    // 하지만 GameEngine 내부에서 'game-canvas'를 쓰도록 변경했으니
    // index.html에 game-canvas를 추가해야 함.
    // 일단 여기서는 Pose 화면을 그리는 작은 캔버스만 관리.

    // Pose Canvas
    const canvas = document.getElementById("canvas");
    canvas.width = 200;
    canvas.height = 200;
    ctx = canvas.getContext("2d");

    // 4. Label Container 설정
    labelContainer = document.getElementById("label-container");
    labelContainer.innerHTML = "";
    for (let i = 0; i < maxPredictions; i++) {
      const div = document.createElement("div");
      div.style.marginBottom = "5px";
      labelContainer.appendChild(div);
    }

    // 5. 콜백 연결
    poseEngine.setPredictionCallback(handlePrediction);
    poseEngine.setDrawCallback(drawPose);

    // 6. 시작
    poseEngine.start();

    // 게임 엔진 초기화 및 시작
    // gameEngine은 별도의 큰 캔버스를 사용 (index.html 수정 필요)
    gameEngine.init('game-canvas');
    startGameMode();

    stopBtn.disabled = false;
  } catch (error) {
    console.error("초기화 중 오류 발생:", error);
    alert("초기화에 실패했습니다. 콘솔을 확인하세요.");
    startBtn.disabled = false;
  }
}

function stop() {
  const startBtn = document.getElementById("startBtn");
  const stopBtn = document.getElementById("stopBtn");

  if (poseEngine) poseEngine.stop();
  if (gameEngine) gameEngine.stop();
  if (stabilizer) stabilizer.reset();

  startBtn.disabled = false;
  stopBtn.disabled = true;
}

function handlePrediction(predictions, pose) {
  // 1. 예측 안정화
  const stabilized = stabilizer.stabilize(predictions);

  // 2. 라벨 업데이트
  for (let i = 0; i < predictions.length; i++) {
    const classPrediction =
      predictions[i].className + ": " + predictions[i].probability.toFixed(2);
    labelContainer.childNodes[i].innerHTML = classPrediction;
  }

  // 3. 가장 높은 확률의 포즈 표시
  const maxPredictionDiv = document.getElementById("max-prediction");
  maxPredictionDiv.innerHTML = stabilized.className || "Waiting...";

  // 4. 게임 엔진에 포즈 전달
  if (gameEngine && gameEngine.isGameActive && stabilized.className) {
    // "Left", "Center", "Right" 전달
    gameEngine.setPlayerPosition(stabilized.className);
  }
}

function drawPose(pose) {
  if (poseEngine.webcam && poseEngine.webcam.canvas) {
    ctx.drawImage(poseEngine.webcam.canvas, 0, 0);
    if (pose) {
      const minPartConfidence = 0.5;
      tmPose.drawKeypoints(pose.keypoints, minPartConfidence, ctx);
      tmPose.drawSkeleton(pose.keypoints, minPartConfidence, ctx);
    }
  }
}

function startGameMode() {
  if (!gameEngine) return;

  // 게임 이벤트 리스너
  gameEngine.setScoreChangeCallback((score, level) => {
    // 필요하면 UI 업데이트 (현재는 캔버스 안에 그림)
  });

  gameEngine.setGameEndCallback((score, level, reason) => {
    alert(`게임 종료! (${reason})\n최종 점수: ${score}`);
  });

  // 게임 시작
  gameEngine.start({ timeLimit: 60 });
}
