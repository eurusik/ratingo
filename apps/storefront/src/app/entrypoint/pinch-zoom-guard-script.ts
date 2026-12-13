export const PINCH_ZOOM_GUARD_SCRIPT =
  "if(matchMedia('(pointer: coarse)').matches){document.addEventListener('gesturestart',function(e){e.preventDefault()},{passive:false});}";
