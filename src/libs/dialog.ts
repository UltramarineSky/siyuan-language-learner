/**
 * 对话框工具
 * 复用 plugin-sample-vite-svelte 的 dialog.ts 模式
 */
import { Dialog } from "siyuan";
import { type SvelteComponent } from "svelte";

export const confirmDialog = (args: {
    title: string;
    content: string | HTMLElement;
    confirm?: (ele?: HTMLElement) => void;
    cancel?: (ele?: HTMLElement) => void;
    width?: string;
    height?: string;
}) => {
    const { title, content, confirm, cancel, width, height } = args;
    const dialog = new Dialog({
        title,
        content: `<div class="b3-dialog__content">
    <div class="ft__breakword"></div>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.siyuan.languages.cancel}</button><div class="fn__space"></div>
    <button class="b3-button b3-button--text">${window.siyuan.languages.confirm}</button>
</div>`,
        width,
        height
    });

    const target: HTMLElement = dialog.element.querySelector(".b3-dialog__content>div.ft__breakword")!;
    if (typeof content === "string") {
        target.innerHTML = content;
    } else {
        target.appendChild(content);
    }

    const btns = dialog.element.querySelectorAll(".b3-button");
    btns[0].addEventListener("click", () => {
        cancel?.(target);
        dialog.destroy();
    });
    btns[1].addEventListener("click", () => {
        confirm?.(target);
        dialog.destroy();
    });
};

export const simpleDialog = (args: {
    title: string;
    ele: HTMLElement | DocumentFragment;
    width?: string;
    height?: string;
    callback?: () => void;
}) => {
    const dialog = new Dialog({
        title: args.title,
        content: `<div class="dialog-content" style="display: flex; height: 100%;"/>`,
        width: args.width,
        height: args.height,
        destroyCallback: args.callback
    });
    dialog.element.querySelector(".dialog-content")!.appendChild(args.ele);
    return {
        dialog,
        close: dialog.destroy.bind(dialog)
    };
};

export const svelteDialog = (args: {
    title: string;
    constructor: (container: HTMLElement) => SvelteComponent;
    width?: string;
    height?: string;
    callback?: () => void;
}) => {
    const container = document.createElement('div');
    container.style.display = 'contents';
    const component = args.constructor(container);
    const { dialog, close } = simpleDialog({
        ...args, ele: container, callback: () => {
            component.$destroy();
            args.callback?.();
        }
    });
    return { component, dialog, close };
};
