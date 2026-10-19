// 用法: osascript -l JavaScript scroll.js x y dy  （在 x,y 处滚动 dy 行，正数向上）
ObjC.import('CoreGraphics');
function run(argv){
  const p=$.CGPointMake(+argv[0],+argv[1]);
  $.CGEventPost($.kCGHIDEventTap,$.CGEventCreateMouseEvent(null,$.kCGEventMouseMoved,p,0));delay(0.1);
  const e=$.CGEventCreateScrollWheelEvent(null,1,1,+argv[2]);$.CGEventPost($.kCGHIDEventTap,e);
}
