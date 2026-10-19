// 用法: osascript -l JavaScript click.js x y  （逻辑坐标）
ObjC.import('CoreGraphics');
function run(argv){
  const p=$.CGPointMake(+argv[0],+argv[1]);
  const mv=$.CGEventCreateMouseEvent(null,$.kCGEventMouseMoved,p,0);$.CGEventPost($.kCGHIDEventTap,mv);delay(0.1);
  const d=$.CGEventCreateMouseEvent(null,$.kCGEventLeftMouseDown,p,0);$.CGEventPost($.kCGHIDEventTap,d);delay(0.05);
  const u=$.CGEventCreateMouseEvent(null,$.kCGEventLeftMouseUp,p,0);$.CGEventPost($.kCGHIDEventTap,u);
}
