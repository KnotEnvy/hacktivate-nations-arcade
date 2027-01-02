// JSDOM provides window and localStorage by default.
// Add lightweight helpers or global mocks here if needed.
import '@testing-library/jest-dom';

// Ensure a clean localStorage across tests
beforeEach(() => {
  try {
    localStorage.clear();
  } catch {}
});

// Mock Web Audio API
Object.defineProperty(window, 'AudioContext', {
  writable: true,
  value: jest.fn().mockImplementation(() => ({
    createOscillator: jest.fn(() => ({
      connect: jest.fn(),
      start: jest.fn(),
      stop: jest.fn(),
      frequency: { value: 0 },
      type: 'sine',
    })),
    createGain: jest.fn(() => ({
      connect: jest.fn(),
      gain: { value: 1 },
    })),
    currentTime: 0,
    destination: {},
    state: 'suspended',
    resume: jest.fn(() => Promise.resolve()),
  })),
});

// Mock Canvas API
const mockCanvasContext = {
  fillRect: jest.fn(),
  clearRect: jest.fn(),
  getImageData: jest.fn(() => ({ data: new Array(4) })),
  putImageData: jest.fn(),
  createImageData: jest.fn(() => ({ data: new Array(4) })),
  setTransform: jest.fn(),
  drawImage: jest.fn(),
  save: jest.fn(),
  fillText: jest.fn(),
  restore: jest.fn(),
  beginPath: jest.fn(),
  moveTo: jest.fn(),
  lineTo: jest.fn(),
  closePath: jest.fn(),
  stroke: jest.fn(),
  translate: jest.fn(),
  scale: jest.fn(),
  rotate: jest.fn(),
  arc: jest.fn(),
  fill: jest.fn(),
  measureText: jest.fn(() => ({ width: 0 })),
  transform: jest.fn(),
  rect: jest.fn(),
  clip: jest.fn(),
} as unknown as CanvasRenderingContext2D;

const mockGetContext = jest.fn((contextId: string) =>
  contextId === '2d' ? mockCanvasContext : null,
) as unknown as HTMLCanvasElement['getContext'];

Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
  writable: true,
  value: mockGetContext,
});

// The shared context remembers every call, and a game makes thousands a frame.
// Forget them after each test, or one long file can fill the machine's memory.
afterEach(() => {
  for (const method of Object.values(mockCanvasContext)) {
    if (jest.isMockFunction(method)) method.mockClear();
  }
  (mockGetContext as unknown as jest.Mock).mockClear();
});
