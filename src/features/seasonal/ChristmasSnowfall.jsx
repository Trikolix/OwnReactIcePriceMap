import { useEffect, useRef } from 'react';
import styled from 'styled-components';

const SNOWFLAKE_COUNT = 84;

const createSnowflake = (width, height, randomY = true) => {
  const depth = Math.random(); // 0 = far, 1 = near
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -12 - Math.random() * 40,
    radius: 1.8 + depth * 2.8,
    speedY: 0.45 + depth * 1.15,
    driftAmplitude: 0.25 + depth * 0.55,
    phase: Math.random() * Math.PI * 2,
    phaseSpeed: 0.01 + Math.random() * 0.02,
    opacity: 0.52 + depth * 0.42,
  };
};

const ChristmasSnowfall = ({ active = false }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      return undefined;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return undefined;
    }

    const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const prefersReducedMotion = Boolean(reducedMotionQuery?.matches);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let animationFrameId = null;
    let flakes = [];

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (flakes.length === 0) {
        flakes = Array.from({ length: SNOWFLAKE_COUNT }, () => createSnowflake(width, height, true));
      }
    };

    const drawFlake = (flake) => {
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${flake.opacity})`;
      ctx.shadowColor = 'rgba(30, 58, 95, 0.38)';
      ctx.shadowBlur = 4;
      ctx.fill();
    };

    const renderFrame = (animate = true) => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < flakes.length; i += 1) {
        const flake = flakes[i];
        if (animate) {
          flake.phase += flake.phaseSpeed;
          flake.y += flake.speedY;
          flake.x += Math.sin(flake.phase) * flake.driftAmplitude;

          if (flake.y > height + 14) {
            flakes[i] = createSnowflake(width, height, false);
          } else if (flake.x > width + 14) {
            flake.x = -10;
          } else if (flake.x < -14) {
            flake.x = width + 10;
          }
        }
        drawFlake(flakes[i]);
      }
    };

    resize();

    if (prefersReducedMotion) {
      renderFrame(false);
      window.addEventListener('resize', resize);
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    const tick = () => {
      if (!document.hidden) {
        renderFrame(true);
      }
      animationFrameId = window.requestAnimationFrame(tick);
    };

    animationFrameId = window.requestAnimationFrame(tick);
    window.addEventListener('resize', resize);

    return () => {
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
      }
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) {
    return null;
  }

  return <SnowCanvas ref={canvasRef} aria-hidden="true" />;
};

export default ChristmasSnowfall;

const SnowCanvas = styled.canvas`
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 950;
`;
