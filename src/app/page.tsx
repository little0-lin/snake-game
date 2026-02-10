'use client';

/* eslint-disable react-hooks/rules-of-hooks */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw, Play, Star, Zap } from 'lucide-react';

interface Position {
  x: number;
  y: number;
}

interface Food extends Position {
  char: string;
}

// 英语文章内容
const ARTICLE = `The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs. How vexingly quick daft zebras jump! The five boxing wizards jump quickly.`;

// 10个升级等级的颜色
const LEVEL_COLORS = [
  '#ef4444', // 红色 - 等级 0
  '#f97316', // 橙色 - 等级 1
  '#eab308', // 黄色 - 等级 2
  '#22c55e', // 绿色 - 等级 3
  '#06b6d4', // 青色 - 等级 4
  '#3b82f6', // 蓝色 - 等级 5
  '#8b5cf6', // 紫色 - 等级 6
  '#ec4899', // 粉色 - 等级 7
  '#6b7280', // 灰色 - 等级 8
  '#000000', // 黑色 - 等级 9
];

const GRID_SIZE = 25;
const CELL_SIZE = 20;
const INITIAL_SPEED = 200; // 降低初始速度
const BASE_SPEED = 200;
const ARTICLE_DISPLAY_HEIGHT = 100; // 文章显示区域高度
const ARTICLE_FONT_SIZE = 14; // 文章字体大小

export default function SnakeGame() {
  const [snake, setSnake] = useState<Position[]>([{ x: 10, y: 10 }, { x: 9, y: 10 }]);
  const [foods, setFoods] = useState<Food[]>([]);
  const [specialFood, setSpecialFood] = useState<Position | null>(null);
  const [direction, setDirection] = useState<Position>({ x: 1, y: 0 });
  const [nextDirection, setNextDirection] = useState<Position>({ x: 1, y: 0 });
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameStarted, setGameStarted] = useState(false);
  const [highScore, setHighScore] = useState(0);
  const [currentCharIndex, setCurrentCharIndex] = useState(0);
  const [visibleArticleStartIndex, setVisibleArticleStartIndex] = useState(0);
  const [wrongLetter, setWrongLetter] = useState(false);
  const [consecutiveMistakes, setConsecutiveMistakes] = useState(0);
  const [level, setLevel] = useState(0);
  const [specialFoodTimer, setSpecialFoodTimer] = useState<number | null>(null);
  const [gameSpeed, setGameSpeed] = useState(INITIAL_SPEED);
  const [speedBoostTimer, setSpeedBoostTimer] = useState<number | null>(null);
  const gameLoopRef = useRef<NodeJS.Timeout>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const specialFoodGenerationRef = useRef<number>(0); // Track special food generation attempts

  // Get current target character
  const currentTargetChar = ARTICLE[currentCharIndex] || '';

  // Get current snake color based on level
  const snakeColor = LEVEL_COLORS[level] || LEVEL_COLORS[0];

  // Get required length for next level (max 32)
  const getRequiredLength = useCallback((lvl: number) => {
    return Math.min(12 + lvl * 5, 32); // 初始12，每级+5，最高32
  }, []);

  // Get current level speed
  const getLevelSpeed = useCallback((lvl: number) => {
    return BASE_SPEED - (BASE_SPEED * 0.05 * lvl); // 每级快5%
  }, []);

  // Helper function to adjust color brightness
  const adjustColor = useCallback((color: string, amount: number): string => {
    const hex = color.replace('#', '');
    const r = Math.max(0, Math.min(255, parseInt(hex.substring(0, 2), 16) + amount));
    const g = Math.max(0, Math.min(255, parseInt(hex.substring(2, 4), 16) + amount));
    const b = Math.max(0, Math.min(255, parseInt(hex.substring(4, 6), 16) + amount));
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }, []);

  // Helper function to check if character is a word boundary (space or punctuation)
  const isWordBoundary = useCallback((char: string): boolean => {
    return char === ' ' || char === '.' || char === ',' || char === '!' || char === '?' || char === ';';
  }, []);

  // Generate foods based on article characters (max 6 foods)
  const generateFoods = useCallback((currentSnake: Position[], currentFoods: Food[], charIndex: number): Food[] => {
    const maxFoods = 6; // 最多6个食物
    const newFoods: Food[] = [...currentFoods];
    
    // Get next available characters from article
    let charIdx = charIndex;
    while (newFoods.length < maxFoods && charIdx < ARTICLE.length) {
      const char = ARTICLE[charIdx];
      
      // Convert spaces to visible symbol
      const displayChar = char === ' ' ? '␣' : char;

      let newFood: Food;
      let isUnique = false;
      let attempts = 0;
      
      while (!isUnique && attempts < 100) {
        newFood = {
          x: Math.floor(Math.random() * GRID_SIZE),
          y: Math.floor(Math.random() * GRID_SIZE),
          char: displayChar,
        };
        isUnique = !currentSnake.some(segment => segment.x === newFood.x && segment.y === newFood.y) &&
                   !newFoods.some(food => food.x === newFood.x && food.y === newFood.y);
        attempts++;
      }

      if (newFood && isUnique) {
        newFoods.push(newFood);
      }
      
      charIdx++;
    }
    
    return newFoods;
  }, []);

  // Generate special food
  const generateSpecialFood = useCallback((currentSnake: Position[]): Position | null => {
    let attempts = 0;
    while (attempts < 100) {
      const pos = {
        x: Math.floor(Math.random() * GRID_SIZE),
        y: Math.floor(Math.random() * GRID_SIZE),
      };
      const isUnique = !currentSnake.some(segment => segment.x === pos.x && segment.y === pos.y) &&
                      !foods.some(food => food.x === pos.x && food.y === pos.y);
      if (isUnique) {
        return pos;
      }
      attempts++;
    }
    return null;
  }, [foods]);

  // Draw game
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid (optional, for visual clarity)
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL_SIZE, 0);
      ctx.lineTo(i * CELL_SIZE, canvas.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL_SIZE);
      ctx.lineTo(canvas.width, i * CELL_SIZE);
      ctx.stroke();
    }

    // Draw special food (star)
    if (specialFood) {
      const timeLeft = specialFoodTimer ? Math.max(0, specialFoodTimer - Date.now()) : 0;
      const alpha = Math.max(0.3, timeLeft / 10000); // Fade out effect
      
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffd700';
      
      // Draw star shape
      const cx = specialFood.x * CELL_SIZE + CELL_SIZE / 2;
      const cy = specialFood.y * CELL_SIZE + CELL_SIZE / 2;
      const spikes = 5;
      const outerRadius = CELL_SIZE / 2;
      const innerRadius = CELL_SIZE / 4;
      
      let rot = Math.PI / 2 * 3;
      let x = cx;
      let y = cy;
      const step = Math.PI / spikes;

      ctx.beginPath();
      ctx.moveTo(cx, cy - outerRadius);
      for (let i = 0; i < spikes; i++) {
        x = cx + Math.cos(rot) * outerRadius;
        y = cy + Math.sin(rot) * outerRadius;
        ctx.lineTo(x, y);
        rot += step;

        x = cx + Math.cos(rot) * innerRadius;
        y = cy + Math.sin(rot) * innerRadius;
        ctx.lineTo(x, y);
        rot += step;
      }
      ctx.lineTo(cx, cy - outerRadius);
      ctx.closePath();
      ctx.fill();
      
      // Draw glow effect
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#ffd700';
      ctx.fill();
      ctx.shadowBlur = 0;
      
      ctx.globalAlpha = 1;
    }

    // Draw foods with characters (all same color to focus on the text)
    foods.forEach(food => {
      // Draw food background (all foods same color)
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(
        food.x * CELL_SIZE + CELL_SIZE / 2,
        food.y * CELL_SIZE + CELL_SIZE / 2,
        CELL_SIZE / 2 - 2,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Draw character
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        food.char,
        food.x * CELL_SIZE + CELL_SIZE / 2,
        food.y * CELL_SIZE + CELL_SIZE / 2 + 1
      );
    });

    // Draw snake with current level color
    snake.forEach((segment, index) => {
      const isHead = index === 0;
      ctx.fillStyle = isHead ? snakeColor : adjustColor(snakeColor, -20); // Body is slightly lighter
      
      // Draw rounded rectangle for snake body
      const padding = 1;
      ctx.beginPath();
      ctx.roundRect(
        segment.x * CELL_SIZE + padding,
        segment.y * CELL_SIZE + padding,
        CELL_SIZE - padding * 2,
        CELL_SIZE - padding * 2,
        isHead ? 4 : 3
      );
      ctx.fill();

      // Draw eyes on snake head based on direction
      if (isHead) {
        ctx.fillStyle = '#fff';
        const eyeSize = 3;
        const eyeOffset = 5;
        let eye1X, eye1Y, eye2X, eye2Y;
        
        if (direction.x === 1) { // Right
          eye1X = segment.x * CELL_SIZE + CELL_SIZE - eyeOffset;
          eye1Y = segment.y * CELL_SIZE + eyeOffset;
          eye2X = segment.x * CELL_SIZE + CELL_SIZE - eyeOffset;
          eye2Y = segment.y * CELL_SIZE + CELL_SIZE - eyeOffset;
        } else if (direction.x === -1) { // Left
          eye1X = segment.x * CELL_SIZE + eyeOffset;
          eye1Y = segment.y * CELL_SIZE + eyeOffset;
          eye2X = segment.x * CELL_SIZE + eyeOffset;
          eye2Y = segment.y * CELL_SIZE + CELL_SIZE - eyeOffset;
        } else if (direction.y === -1) { // Up
          eye1X = segment.x * CELL_SIZE + eyeOffset;
          eye1Y = segment.y * CELL_SIZE + eyeOffset;
          eye2X = segment.x * CELL_SIZE + CELL_SIZE - eyeOffset;
          eye2Y = segment.y * CELL_SIZE + eyeOffset;
        } else { // Down
          eye1X = segment.x * CELL_SIZE + eyeOffset;
          eye1Y = segment.y * CELL_SIZE + CELL_SIZE - eyeOffset;
          eye2X = segment.x * CELL_SIZE + CELL_SIZE - eyeOffset;
          eye2Y = segment.y * CELL_SIZE + CELL_SIZE - eyeOffset;
        }
        
        ctx.beginPath();
        ctx.arc(eye1X, eye1Y, eyeSize, 0, Math.PI * 2);
        ctx.arc(eye2X, eye2Y, eyeSize, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(eye1X, eye1Y, eyeSize / 2, 0, Math.PI * 2);
        ctx.arc(eye2X, eye2Y, eyeSize / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Draw article display area at bottom
    const gameAreaHeight = GRID_SIZE * CELL_SIZE;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, gameAreaHeight, canvas.width, ARTICLE_DISPLAY_HEIGHT);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, gameAreaHeight);
    ctx.lineTo(canvas.width, gameAreaHeight);
    ctx.stroke();

    // Draw article text
    ctx.font = `${ARTICLE_FONT_SIZE}px Arial`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    
    let x = 10;
    let y = gameAreaHeight + 20;
    const lineHeight = Math.ceil(ARTICLE_FONT_SIZE * 1.3);
    
    for (let i = visibleArticleStartIndex; i < ARTICLE.length && y < canvas.height - 10; i++) {
      const char = ARTICLE[i];
      const isPast = i < currentCharIndex;
      const isCurrent = i === currentCharIndex;
      
      const displayChar = char === ' ' ? '␣' : char;
      
      // Set color based on status
      if (isPast) {
        ctx.fillStyle = '#22c55e';
      } else if (isCurrent) {
        ctx.fillStyle = '#16a34a';
        ctx.font = `bold ${ARTICLE_FONT_SIZE + 2}px Arial`;
      } else {
        ctx.fillStyle = '#64748b';
        ctx.font = `${ARTICLE_FONT_SIZE}px Arial`;
      }
      
      // Wrap text if needed
      if (x + 10 > canvas.width) {
        x = 10;
        y += lineHeight;
      }
      
      // Stop if we've run out of space
      if (y + lineHeight > canvas.height - 10) break;
      
      // Draw character
      ctx.fillText(displayChar, x, y);
      x += ctx.measureText(displayChar).width;
    }
  }, [snake, foods, direction, currentTargetChar, specialFood, specialFoodTimer, snakeColor, adjustColor, currentCharIndex, visibleArticleStartIndex]);

  // Handle wrong letter animation
  useEffect(() => {
    if (wrongLetter) {
      const timer = setTimeout(() => setWrongLetter(false), 300);
      return () => clearTimeout(timer);
    }
  }, [wrongLetter]);

  // Load high score from localStorage on client mount
  // Note: setState in useEffect is necessary here to sync localStorage with client state
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedHighScore = localStorage.getItem('snakeHighScore');
      if (savedHighScore) {
        setHighScore(parseInt(savedHighScore));
      }
    }
  }, []);

  // Handle game over
  const handleGameOver = useCallback(() => {
    setGameOver(true);
    setGameStarted(false);
    clearInterval(gameLoopRef.current);
    setSpecialFood(null);
    setSpecialFoodTimer(null);
    setSpeedBoostTimer(null);
    // Update high score
    setHighScore(prev => {
      const newHighScore = Math.max(prev, score);
      localStorage.setItem('snakeHighScore', newHighScore.toString());
      return newHighScore;
    });
  }, [score]);

  // Handle level up
  const handleLevelUp = useCallback(() => {
    const newLevel = Math.min(level + 1, 9); // Max level 9
    setLevel(newLevel);
    const newSpeed = getLevelSpeed(newLevel);
    setGameSpeed(newSpeed);
    setScore(prev => prev + 50); // Bonus points for leveling up
  }, [level, getLevelSpeed]);

  // Check if special food should be generated
  useEffect(() => {
    if (!gameStarted || gameOver) return;

    const requiredLength = getRequiredLength(level);
    
    if (snake.length > requiredLength) {
      // Generate special food at random time within 30 seconds
      const delay = Math.random() * 30000;
      const generationId = ++specialFoodGenerationRef.current;
      
      const timer = setTimeout(() => {
        // Only generate if this is the latest attempt
        if (generationId !== specialFoodGenerationRef.current) return;
        
        if (gameStarted && !gameOver && snake.length > requiredLength && !specialFood) {
          const newSpecialFood = generateSpecialFood(snake);
          if (newSpecialFood) {
            setSpecialFood(newSpecialFood);
            setSpecialFoodTimer(Date.now() + 10000); // 10 seconds to collect
          }
        }
      }, delay);

      return () => clearTimeout(timer);
    }
  }, [gameStarted, gameOver, snake.length, level, getRequiredLength, generateSpecialFood, specialFood]);

  // Game logic update
  const update = useCallback(() => {
    setDirection(nextDirection);

    // Check if special food has expired
    if (specialFood && specialFoodTimer && Date.now() > specialFoodTimer) {
      setSpecialFood(null);
      setSpecialFoodTimer(null);
    }

    // Check if speed boost should be restored
    if (speedBoostTimer && Date.now() > speedBoostTimer) {
      // Restore normal speed
      setGameSpeed(getLevelSpeed(level));
      setSpeedBoostTimer(null);
    }

    setSnake(prevSnake => {
      const newSnake = [...prevSnake];
      const head = {
        x: newSnake[0].x + nextDirection.x,
        y: newSnake[0].y + nextDirection.y,
      };

      // Check wall collision
      if (
        head.x < 0 ||
        head.x >= GRID_SIZE ||
        head.y < 0 ||
        head.y >= GRID_SIZE
      ) {
        handleGameOver();
        return prevSnake;
      }

      // Check self collision
      if (newSnake.some(segment => segment.x === head.x && segment.y === head.y)) {
        handleGameOver();
        return prevSnake;
      }

      newSnake.unshift(head);

      // Check special food collision
      if (specialFood && head.x === specialFood.x && head.y === specialFood.y) {
        // Eat special food - level up!
        setSpecialFood(null);
        setSpecialFoodTimer(null);
        
        // Reduce snake length to 30%
        const newLength = Math.ceil(newSnake.length * 0.3);
        const trimmedSnake = newSnake.slice(0, newLength);
        
        handleLevelUp();
        return trimmedSnake;
      }

      // Check regular food collision
      const eatenFoodIndex = foods.findIndex(food => food.x === head.x && food.y === head.y);
      if (eatenFoodIndex !== -1) {
        const eatenFood = foods[eatenFoodIndex];
        // Convert target char for comparison (spaces are displayed as ␣)
        const targetDisplayChar = currentTargetChar === ' ' ? '␣' : currentTargetChar;
        
        if (eatenFood.char === targetDisplayChar) {
          // Correct letter!
          setScore(prev => prev + 10);
          setCurrentCharIndex(prev => {
            const newIndex = prev + 1;
            
            // Check if we completed a word (word followed by space or punctuation)
            const currentChar = ARTICLE[prev];
            if (isWordBoundary(currentChar)) {
              // Count how many words have been completed
              let wordCount = 0;
              for (let i = 0; i < newIndex; i++) {
                if (isWordBoundary(ARTICLE[i])) {
                  wordCount++;
                }
              }
              
              // After 5 words, start removing completed words from display
              if (wordCount > 5) {
                // Find the position of the 5th word boundary
                let boundaryCount = 0;
                let newStartIndex = 0;
                for (let i = 0; i < newIndex; i++) {
                  if (isWordBoundary(ARTICLE[i])) {
                    boundaryCount++;
                    if (boundaryCount > 5) {
                      newStartIndex = i + 1;
                      break;
                    }
                  }
                }
                setVisibleArticleStartIndex(newStartIndex);
              }
            }
            
            // Check if game completed
            if (newIndex >= ARTICLE.length) {
              setGameOver(true);
              setGameStarted(false);
              clearInterval(gameLoopRef.current);
            }
            return newIndex;
          });
          setConsecutiveMistakes(0); // Reset consecutive mistakes on correct letter
          setFoods(prevFoods => {
            const newFoods = [...prevFoods];
            newFoods.splice(eatenFoodIndex, 1);
            return generateFoods(newSnake, newFoods, currentCharIndex + 1);
          });
        } else {
          // Wrong letter - apply penalty!
          setWrongLetter(true);
          setConsecutiveMistakes(prev => prev + 1); // Increment consecutive mistakes
          
          // Calculate deduction: 5 points × consecutive mistakes
          const deduction = 5 * (consecutiveMistakes + 1);
          setScore(prev => Math.max(0, prev - deduction));
          
          // Set speed boost timer (5 seconds)
          setSpeedBoostTimer(Date.now() + 5000);
          
          // Immediately increase speed to 150% (faster = lower delay)
          const boostedSpeed = getLevelSpeed(level) * 0.667; // 1/1.5 = 0.667
          setGameSpeed(boostedSpeed);
          
          // Remove wrong food and regenerate
          setFoods(prevFoods => {
            const newFoods = [...prevFoods];
            newFoods.splice(eatenFoodIndex, 1);
            return generateFoods(newSnake, newFoods, currentCharIndex);
          });
          // Pop to keep snake length same (don't grow when eating wrong food)
          newSnake.pop();
        }
      } else {
        newSnake.pop();
      }

      return newSnake;
    });
  }, [nextDirection, foods, specialFood, specialFoodTimer, currentTargetChar, currentCharIndex, generateFoods, handleGameOver, handleLevelUp, isWordBoundary, level, getLevelSpeed, speedBoostTimer, consecutiveMistakes]);

  // Start game
  const startGame = useCallback(() => {
    const initialSnake = [{ x: 12, y: 12 }, { x: 11, y: 12 }]; // Center position for larger grid
    setSnake(initialSnake);
    setDirection({ x: 1, y: 0 });
    setNextDirection({ x: 1, y: 0 });
    setScore(0);
    setCurrentCharIndex(0);
    setVisibleArticleStartIndex(0);
    setConsecutiveMistakes(0);
    setLevel(0);
    setGameSpeed(INITIAL_SPEED);
    setGameOver(false);
    setGameStarted(true);
    setSpecialFood(null);
    setSpecialFoodTimer(null);
    setSpeedBoostTimer(null);
    setFoods(generateFoods(initialSnake, [], 0));
  }, [generateFoods]);

  // Restart game
  const restartGame = useCallback(() => {
    startGame();
  }, [startGame]);

  // Handle keyboard input (WSAD)
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (!gameStarted || gameOver) return;

      const key = e.key.toLowerCase();
      
      switch (key) {
        case 'w':
          e.preventDefault();
          setNextDirection(prev => (prev.y === 0 ? { x: 0, y: -1 } : prev));
          break;
        case 's':
          e.preventDefault();
          setNextDirection(prev => (prev.y === 0 ? { x: 0, y: 1 } : prev));
          break;
        case 'a':
          e.preventDefault();
          setNextDirection(prev => (prev.x === 0 ? { x: -1, y: 0 } : prev));
          break;
        case 'd':
          e.preventDefault();
          setNextDirection(prev => (prev.x === 0 ? { x: 1, y: 0 } : prev));
          break;
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [gameStarted, gameOver]);

  // Game loop
  useEffect(() => {
    if (gameStarted && !gameOver) {
      gameLoopRef.current = setInterval(update, gameSpeed);
    } else {
      clearInterval(gameLoopRef.current);
    }

    return () => clearInterval(gameLoopRef.current);
  }, [gameStarted, gameOver, update, gameSpeed]);

  // Draw game whenever snake or food changes
  useEffect(() => {
    draw();
  }, [draw]);

  // Auto-scroll article display (disabled to prevent page scrolling)
  // useEffect(() => {
  //   if (articleDisplayRef.current) {
  //     const charElement = articleDisplayRef.current.querySelector(`[data-index="${currentCharIndex}"]`);
  //     if (charElement) {
  //       charElement.scrollIntoView({
  //         behavior: 'smooth',
  //         block: 'center',
  //         inline: 'nearest',
  //       });
  //     }
  //   }
  // }, [currentCharIndex]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center p-4">
      <Card className="p-6 shadow-xl max-w-2xl w-full">
        <div className="space-y-4">
          {/* Header */}
          <div className="text-center space-y-2">
            <h1 className="text-3xl font-bold text-slate-800 dark:text-slate-100">📝 英语文章贪吃蛇</h1>
            <div className="flex justify-center gap-6 text-sm flex-wrap">
              <div className="text-slate-600 dark:text-slate-300">
                得分: <span className={`font-bold text-lg ${wrongLetter ? 'text-red-600' : 'text-green-600 dark:text-green-400'}`}>{score}</span>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                进度: <span className="font-bold text-lg text-blue-600 dark:text-blue-400">{currentCharIndex}/{ARTICLE.length}</span>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                等级: <span className="font-bold text-lg" style={{ color: snakeColor }}>Lv.{level + 1}</span>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                长度: <span className="font-bold text-lg text-orange-600 dark:text-orange-400">{snake.length}</span>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                最高分: <span className="font-bold text-lg text-slate-700 dark:text-slate-200">{highScore}</span>
              </div>
              {consecutiveMistakes > 0 && (
                <div className="text-slate-600 dark:text-slate-300">
                  连续错误: <span className="font-bold text-lg text-red-600 dark:text-red-400">{consecutiveMistakes}</span>
                </div>
              )}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              当前目标: <span className="font-bold text-xl text-green-600 dark:text-green-400">{currentTargetChar === ' ' ? '␣' : currentTargetChar || '✓ 完成!'}</span>
            </div>
            {level < 9 && (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                下一级需要长度: {getRequiredLength(level)}
              </div>
            )}
          </div>

          {/* Game Canvas */}
          <div className={`relative bg-slate-200 dark:bg-slate-700 rounded-lg p-2 transition-all duration-300 ${wrongLetter ? 'animate-pulse bg-red-200 dark:bg-red-700' : ''}`}>
            <canvas
              ref={canvasRef}
              width={GRID_SIZE * CELL_SIZE}
              height={GRID_SIZE * CELL_SIZE + ARTICLE_DISPLAY_HEIGHT}
              className="block mx-auto bg-white dark:bg-slate-800 rounded"
            />

            {/* Game Over Overlay */}
            {gameOver && currentCharIndex < ARTICLE.length - 1 && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
                <div className="text-center space-y-3 bg-white dark:bg-slate-800 p-6 rounded-lg shadow-2xl">
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400">游戏结束!</p>
                  <p className="text-slate-600 dark:text-slate-300">得分: {score}</p>
                  <p className="text-slate-600 dark:text-slate-300">进度: {currentCharIndex}/{ARTICLE.length}</p>
                  <p className="text-slate-600 dark:text-slate-300">等级: Lv.{level + 1}</p>
                  {consecutiveMistakes > 0 && (
                    <p className="text-red-600 dark:text-red-400">连续错误: {consecutiveMistakes}</p>
                  )}
                  <Button onClick={restartGame} className="gap-2">
                    <RotateCcw className="h-4 w-4" />
                    重新开始
                  </Button>
                </div>
              </div>
            )}

            {/* Completed Overlay */}
            {gameOver && currentCharIndex >= ARTICLE.length - 1 && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
                <div className="text-center space-y-3 bg-white dark:bg-slate-800 p-6 rounded-lg shadow-2xl">
                  <p className="text-2xl font-bold text-green-600 dark:text-green-400">🎉 恭喜完成!</p>
                  <p className="text-slate-600 dark:text-slate-300">最终得分: {score}</p>
                  <p className="text-slate-600 dark:text-slate-300">最终等级: Lv.{level + 1}</p>
                  <Button onClick={restartGame} className="gap-2">
                    <RotateCcw className="h-4 w-4" />
                    再来一次
                  </Button>
                </div>
              </div>
            )}

            {/* Start Game Overlay */}
            {!gameStarted && !gameOver && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
                <div className="text-center space-y-4 bg-white dark:bg-slate-800 p-8 rounded-lg shadow-2xl max-w-md">
                  <p className="text-xl font-bold text-slate-700 dark:text-slate-200">🐍 英语打字练习</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    控制: W(上) A(左) S(下) D(右)<br/>
                    吃掉绿色目标字母升级蛇<br/>
                    <span className="text-yellow-500">★ 特殊食物可升级!</span>
                  </p>
                  <div className="text-xs text-left bg-slate-100 dark:bg-slate-700 p-3 rounded">
                    <p className="font-semibold mb-1">升级系统:</p>
                    <p>• 初始长度12后生成特殊食物</p>
                    <p>• 吃下特殊食物: 速度↑ 长度↓30% 颜色变化</p>
                    <p>• 10个等级: 红→橙→黄→绿→青→蓝→紫→粉→灰→黑</p>
                  </div>
                  <Button onClick={startGame} className="gap-2 bg-green-600 hover:bg-green-700">
                    <Play className="h-4 w-4" />
                    开始游戏
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="space-y-3">
            <p className="text-center text-sm text-slate-500 dark:text-slate-400">
              使用 <span className="font-bold text-green-600 dark:text-green-400">WASD</span> 键控制蛇的移动，按顺序吃掉绿色目标字母
            </p>
            
            {/* Mobile Controls */}
            <div className="flex flex-col items-center gap-2 md:hidden">
              <Button
                variant="outline"
                size="icon"
                className="w-14 h-14"
                onClick={() => gameStarted && !gameOver && setNextDirection(prev => (prev.y === 0 ? { x: 0, y: -1 } : prev))}
              >
                <ArrowUp className="h-6 w-6" />
              </Button>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="w-14 h-14"
                  onClick={() => gameStarted && !gameOver && setNextDirection(prev => (prev.x === 0 ? { x: -1, y: 0 } : prev))}
                >
                  <ArrowLeft className="h-6 w-6" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="w-14 h-14"
                  onClick={() => gameStarted && !gameOver && setNextDirection(prev => (prev.x === 0 ? { x: 1, y: 0 } : prev))}
                >
                  <ArrowRight className="h-6 w-6" />
                </Button>
              </div>
              <Button
                variant="outline"
                size="icon"
                className="w-14 h-14"
                onClick={() => gameStarted && !gameOver && setNextDirection(prev => (prev.y === 0 ? { x: 0, y: 1 } : prev))}
              >
                <ArrowDown className="h-6 w-6" />
              </Button>
            </div>

            {/* Desktop Instructions */}
            <div className="hidden md:flex justify-center gap-2 text-xs text-slate-400">
              <kbd className="px-2 py-1 bg-slate-100 dark:bg-slate-700 rounded">W</kbd>
              <kbd className="px-2 py-1 bg-slate-100 dark:bg-slate-700 rounded">A</kbd>
              <kbd className="px-2 py-1 bg-slate-100 dark:bg-slate-700 rounded">S</kbd>
              <kbd className="px-2 py-1 bg-slate-100 dark:bg-slate-700 rounded">D</kbd>
              <span className="px-2">控制方向</span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
