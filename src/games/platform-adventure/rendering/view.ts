// The shape of the canvas. Nothing here is a rule.
//
// The chamber is always drawn at the same zoom, so every screen sees the same
// 640 level pixels from side to side: a guard or a trap ahead comes into view
// at the same distance on a phone as on a desk. An upright phone's canvas is
// taller and no wider, so it shows more of the chamber above and below (992
// level pixels at 1240 tall, against 480), and its words and buttons are
// drawn larger.
//
// A closer camera was not used. Kael runs at 170 level pixels a second with
// 370 in view ahead of him, which is 2.2 seconds of warning of a pit or a
// guard. A camera 1.2 times closer would show 317 (1.9 seconds), and one 1.5
// times closer 263 (1.5 seconds).
import { VIEW_H, VIEW_W } from '../core/config';

export const view = {
    /** The canvas's height; its width is always 800. */
    h: VIEW_H,
    /** An upright phone. */
    tall: false,
};

/** Follow the canvas. True when the shape changed. */
export function setViewHeight(height: number): boolean {
    const h = height > VIEW_H ? Math.round(height) : VIEW_H;
    if (h === view.h) return false;
    view.h = h;
    view.tall = h > VIEW_H;
    return true;
}

/** The smallest letter an upright phone is given: 11 CSS px at 320 wide. */
export const TALL_TYPE = 28;
/** The smallest side of anything tapped there: 44 CSS px at 320 wide. */
export const TALL_TAP = 110;
/** What the shell's shrunken end-of-run picture needs. */
export const ENDED_TYPE = 42;

/** Lettering drawn straight onto the canvas: larger on an upright phone. */
export const lettering = (size: number): number => (view.tall ? Math.max(TALL_TYPE, Math.round(size * 1.28)) : size);

/**
 * Menus are laid out on 800x600. Upright they are drawn 1.4 times the size
 * about the middle of the canvas, which shows layout x from 114 to 686.
 */
export const MENU_SCALE = 1.4;

export const menuScale = (): number => (view.tall ? MENU_SCALE : 1);

/** Draws a menu laid out on 800x600 where this canvas shows it. */
export function inMenuSpace(ctx: CanvasRenderingContext2D, draw: () => void): void {
    if (!view.tall) {
        draw();
        return;
    }
    ctx.save();
    ctx.translate(VIEW_W / 2, view.h / 2);
    ctx.scale(MENU_SCALE, MENU_SCALE);
    ctx.translate(-VIEW_W / 2, -VIEW_H / 2);
    draw();
    ctx.restore();
}

/** A tap on the canvas, as a point of the 800x600 menu layout. */
export function menuPoint(p: { x: number; y: number }): { x: number; y: number } {
    if (!view.tall) return p;
    return { x: VIEW_W / 2 + (p.x - VIEW_W / 2) / MENU_SCALE, y: VIEW_H / 2 + (p.y - view.h / 2) / MENU_SCALE };
}

/** Layout y of the canvas's top and bottom edges, for art that runs off them. */
export const menuTop = (): number => (view.tall ? VIEW_H / 2 - view.h / 2 / MENU_SCALE : 0);
export const menuBottom = (): number => (view.tall ? VIEW_H / 2 + view.h / 2 / MENU_SCALE : VIEW_H);
