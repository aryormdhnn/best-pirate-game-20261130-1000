// Keyboard and mouse, in game coordinates. Keys are read by name so the
// help text and the code never drift apart.

export function createInput(canvas) {
  const input = {
    left: false,
    right: false,
    sailUp: false, // edge-triggered: consumed by the ship update
    sailDown: false,
    firePort: false, // edge-triggered
    fireStarboard: false, // edge-triggered
    dock: false, // edge-triggered
    restart: false, // edge-triggered
    start: false, // edge-triggered
    help: false, // edge-triggered
    mute: false, // edge-triggered
    mouseX: 0,
    mouseY: 0,
    clicked: false, // edge-triggered: a mouse click this frame
    clickX: 0,
    clickY: 0,
    keys: new Set(),
  };

  const down = (e) => {
    if (e.repeat) return;
    input.keys.add(e.code);
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        input.left = true;
        break;
      case 'ArrowRight':
      case 'KeyD':
        input.right = true;
        break;
      case 'ArrowUp':
      case 'KeyW':
        input.sailUp = true;
        break;
      case 'ArrowDown':
      case 'KeyS':
        input.sailDown = true;
        break;
      case 'KeyQ':
        input.firePort = true;
        break;
      case 'KeyE':
        input.fireStarboard = true;
        break;
      case 'KeyT':
        input.dock = true;
        break;
      case 'KeyR':
        input.restart = true;
        break;
      case 'Enter':
      case 'Space':
        input.start = true;
        break;
      case 'KeyH':
        input.help = true;
        break;
      case 'KeyM':
        input.mute = true;
        break;
      default:
        break;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  };

  const up = (e) => {
    input.keys.delete(e.code);
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
  };

  const move = (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  };

  const click = (e) => {
    move(e);
    input.clicked = true;
    input.clickX = input.mouseX;
    input.clickY = input.mouseY;
  };

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mousedown', click);

  /** Clear the edge-triggered flags after the frame reads them. */
  input.endFrame = () => {
    input.firePort = false;
    input.fireStarboard = false;
    input.dock = false;
    input.restart = false;
    input.start = false;
    input.help = false;
    input.mute = false;
    input.clicked = false;
  };

  return input;
}
