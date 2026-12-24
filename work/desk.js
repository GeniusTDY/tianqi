const { connect, sleep } = require('/workspace/work/mobile_lib');

async function desk(port = 9224) {
  const b = await connect(port);
  const S = b.send;
  const mouse = (type, x, y, extra = {}) => S('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: 'left', clickCount: 1 }, extra));
  const moveTo = (x, y) => mouse('mouseMoved', x, y, { button: 'none', buttons: 0 });
  const click = async (x, y, wait = 250) => {
    await moveTo(x, y);
    await mouse('mousePressed', x, y, { buttons: 1 });
    await sleep(50);
    await mouse('mouseReleased', x, y, { buttons: 0 });
    await sleep(wait);
  };
  const layout = () => b.ev(`(function(){var r=window.xfruntime;return (r&&r.running_layout&&r.running_layout.name)||'';})()`);
  return Object.assign(b, { mouse, moveTo, click, layout });
}
module.exports = { desk, sleep };
