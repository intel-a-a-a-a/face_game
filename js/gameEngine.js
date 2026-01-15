/**
 * gameEngine.js
 * 과일 받기 게임 (Fruit Catcher) 로직
 * - 플레이어(바구니) 이동
 * - 떨어지는 물체 관리
 * - 충돌 감지
 * - Canvas 렌더링
 */

class GameEngine {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        this.isGameActive = false;

        // 게임 상태
        this.score = 0;
        this.level = 1;
        this.lives = 3;
        this.timeLimit = 60; // 60초 제한

        // 플레이어 (바구니)
        this.player = {
            position: 'Center', // Left, Center, Right
            x: 0,
            y: 0,
            width: 60,
            height: 40,
            color: '#8B4513' // 갈색 바구니
        };

        // 떨어지는 물체들
        this.fallingObjects = [];
        this.spawnTimer = 0;
        this.lastTime = 0;

        // 게임 루프
        this.animationFrameId = null;

        // 콜백
        this.onScoreChange = null;
        this.onGameEnd = null;
        this.onLifeChange = null;

        // 레인 설정 (화면을 3분할)
        this.lanes = {
            Left: 0,
            Center: 0,
            Right: 0
        };
    }

    init(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.resize();

        // 화면 크기 변경 시 리사이징
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        if (!this.canvas) return;

        // 이미 부모 컨테이너가 반응형이므로 canvas size를 맞춤
        const container = this.canvas.parentElement;
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;

        // 레인 좌표 계산
        const laneWidth = this.canvas.width / 3;
        this.lanes.Left = laneWidth * 0.5;
        this.lanes.Center = laneWidth * 1.5;
        this.lanes.Right = laneWidth * 2.5;

        // 플레이어 초기 Y 위치 (바닥에서 조금 위)
        this.player.y = this.canvas.height - 60;
    }

    start(config = {}) {
        if (!this.canvas) this.init('game-canvas');

        this.isGameActive = true;
        this.score = 0;
        this.level = 1;
        this.lives = 3;
        this.timeLimit = config.timeLimit || 60;
        this.player.position = 'Center';
        this.fallingObjects = [];
        this.lastTime = performance.now();

        // 3초 카운트다운 같은건 UI에서 처리한다고 가정하고 바로 시작
        this.loop();

        // 1초마다 시간 감소
        this.gameTimer = setInterval(() => {
            if (this.isGameActive) {
                this.timeLimit--;
                if (this.timeLimit <= 0) {
                    this.gameOver("Time Over!");
                }
            }
        }, 1000);
    }

    stop() {
        this.isGameActive = false;
        if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
        if (this.gameTimer) clearInterval(this.gameTimer);
    }

    gameOver(reason) {
        this.stop();
        if (this.onGameEnd) {
            this.onGameEnd(this.score, this.level, reason);
        }
    }

    // 포즈 입력 처리 ('Left', 'Right', 'Center')
    setPlayerPosition(poseName) {
        if (!this.isGameActive) return;

        // 다시 직관적으로 변경: Left -> Left, Right -> Right
        // CSS에서 이중 반전(Double Flip)을 제거했으므로, 이제 정방향 매핑이 맞습니다.
        if (['Left', 'Right', 'Center'].includes(poseName)) {
            this.player.position = poseName;
        }
    }

    loop(currentTime = performance.now()) {
        if (!this.isGameActive) return;

        const deltaTime = (currentTime - this.lastTime) / 1000; // 초 단위
        this.lastTime = currentTime;

        this.update(deltaTime);
        this.draw();

        this.animationFrameId = requestAnimationFrame((time) => this.loop(time));
    }

    update(deltaTime) {
        // 1. 물체 생성
        this.spawnTimer -= deltaTime;
        if (this.spawnTimer <= 0) {
            this.spawnObject();
            // 레벨이 오를수록 생성 속도 빨라짐 (기본 속도 상향 조절)
            // 기존: Math.max(0.5, 2.0 - (this.level * 0.1))
            // 변경: 더 빨리 나옴
            this.spawnTimer = Math.max(0.3, 1.5 - (this.level * 0.1));
        }

        // 2. 물체 이동 및 충돌 처리
        const laneWidth = this.canvas.width / 3;
        const playerX = this.lanes[this.player.position];

        // 부드러운 플레이어 이동 (Lerp)
        // 현재 x위치에서 목표 x위치로 부드럽게
        this.player.x = playerX; // 일단 즉시 이동 (부드럽게 하려면 lerp 적용)

        for (let i = this.fallingObjects.length - 1; i >= 0; i--) {
            const obj = this.fallingObjects[i];

            // 이동 (레벨마다 빨라짐)
            // 기존: 150 + (this.level * 20);
            // 변경: 300 + (this.level * 30); (시원시원하게)
            const speed = 300 + (this.level * 30);
            obj.y += speed * deltaTime;

            // 충돌 체크 (플레이어와)
            // 간단하게: 같은 레인 && Y좌표가 겹치면
            // 판정 범위도 조금 넉넉하게 수정 (반지름 20 -> 30)
            if (obj.lane === this.player.position &&
                obj.y + obj.radius > this.player.y &&
                obj.y - obj.radius < this.player.y + this.player.height) {

                // 충돌!
                this.handleCollision(obj);
                this.fallingObjects.splice(i, 1);
                continue;
            }

            // 화면 밖으로 나감 (놓침)
            if (obj.y > this.canvas.height) {
                if (obj.type !== 'bomb') {
                    // 과일 놓치면 생명 감소? (규칙에 따라)
                    this.loseLife();
                }
                this.fallingObjects.splice(i, 1);
            }
        }
    }

    spawnObject() {
        const laneKeys = ['Left', 'Center', 'Right'];
        const randomLane = laneKeys[Math.floor(Math.random() * laneKeys.length)];

        // 20% 확률로 폭탄, 80% 과일
        const isBomb = Math.random() < 0.2;
        const type = isBomb ? 'bomb' : (Math.random() < 0.5 ? 'apple' : 'orange');

        this.fallingObjects.push({
            lane: randomLane,
            x: this.lanes[randomLane],
            y: -50,
            type: type, // 'apple', 'orange', 'bomb'
            radius: 30 // 판정 크기 증가
        });
    }

    handleCollision(obj) {
        if (obj.type === 'bomb') {
            this.loseLife();
        } else {
            // 점수 획득
            const points = obj.type === 'apple' ? 100 : 200;
            this.score += points;

            // 레벨업 체크 (1000점 마다)
            if (Math.floor(this.score / 1000) >= this.level) {
                this.level++;
            }

            if (this.onScoreChange) {
                this.onScoreChange(this.score, this.level);
            }
        }
    }

    loseLife() {
        this.lives--;
        if (this.onLifeChange) this.onLifeChange(this.lives);

        if (this.lives <= 0) {
            this.gameOver("Game Over");
        }
    }

    draw() {
        // 캔버스 클리어
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // 1. 레인 가이드 라인 (흐릿하게)
        this.ctx.strokeStyle = 'rgba(0,0,0,0.05)'; // 더 연하게
        this.ctx.lineWidth = 2;
        const laneWidth = this.canvas.width / 3;
        this.ctx.beginPath();
        this.ctx.moveTo(laneWidth, 0);
        this.ctx.lineTo(laneWidth, this.canvas.height);
        this.ctx.moveTo(laneWidth * 2, 0);
        this.ctx.lineTo(laneWidth * 2, this.canvas.height);
        this.ctx.stroke();

        // 2. 플레이어 (바구니) 그리기
        this.ctx.fillStyle = this.player.color;
        // 중앙 정렬을 위해 x - props/2
        const pX = this.player.x - (this.player.width / 2);
        this.ctx.fillRect(pX, this.player.y, this.player.width, this.player.height);

        // 바구니 텍스트
        this.ctx.fillStyle = "white";
        this.ctx.font = "14px Arial";
        this.ctx.textAlign = "center";
        this.ctx.fillText("Basket", this.player.x, this.player.y + 25);

        // 3. 떨어지는 물체 그리기 (동그라미 배경 제거)
        this.ctx.textAlign = "center";
        this.ctx.textBaseline = "middle";
        this.ctx.font = "50px Arial"; // 이모티콘 크게

        for (const obj of this.fallingObjects) {
            // 배경 그리기 제거 (동그라미 삭제)
            // 이모티콘만 그림
            let emoji = "";
            if (obj.type === 'apple') emoji = "🍎";
            else if (obj.type === 'orange') emoji = "🍊";
            else if (obj.type === 'bomb') emoji = "💣";

            this.ctx.fillText(emoji, obj.x, obj.y);
        }

        // 상단 정보 (남은 시간, 생명)
        this.ctx.textBaseline = "alphabetic"; // 원복
        this.ctx.fillStyle = "black";
        this.ctx.font = "20px Arial";
        this.ctx.textAlign = "left";
        this.ctx.fillText(`Time: ${this.timeLimit}`, 10, 30);
        this.ctx.textAlign = "right";
        this.ctx.fillText(`Lives: ${"❤️".repeat(this.lives)}`, this.canvas.width - 10, 30);
    } // End of draw

    setScoreChangeCallback(cb) { this.onScoreChange = cb; }
    setGameEndCallback(cb) { this.onGameEnd = cb; }
    setLifeChangeCallback(cb) { this.onLifeChange = cb; }
}

window.GameEngine = GameEngine;
