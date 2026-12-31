/** Whether this browser can draw the detailed maps at all. */
export const canDraw = () => typeof WebGL2RenderingContext !== 'undefined'
