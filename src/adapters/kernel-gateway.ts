/**
 * 思源内核 API 封装
 * 复用 plugin-sample-vite-svelte 的 api.ts 模式
 */
import { fetchPost, fetchSyncPost, IWebSocketData } from "siyuan";

async function request(url: string, data: any, returnType: 'data' | 'response' = 'data') {
    const response: IWebSocketData = await fetchSyncPost(url, data);
    const res = response.code === 0 ? response.data : null;
    return returnType === 'data' ? res : response;
}

// ======================== 笔记本 ========================

export async function lsNotebooks(): Promise<IReslsNotebooks> {
    return request('/api/notebook/lsNotebooks', '');
}

export async function openNotebook(notebook: NotebookId) {
    return request('/api/notebook/openNotebook', { notebook });
}

export async function closeNotebook(notebook: NotebookId) {
    return request('/api/notebook/closeNotebook', { notebook });
}

// ======================== 文件树 ========================

export async function createDocWithMd(notebook: NotebookId, path: string, markdown: string): Promise<DocumentId> {
    return request('/api/filetree/createDocWithMd', { notebook, path, markdown });
}

export async function removeDocByID(id: string) {
    return request('/api/filetree/removeDocByID', { id });
}

export async function getHPathByID(id: BlockId): Promise<string> {
    return request('/api/filetree/getHPathByID', { id });
}

export async function getPathByID(id: BlockId): Promise<string> {
    return request('/api/filetree/getPathByID', { id });
}

// ======================== 块操作 ========================

export async function getBlockByID(blockId: string): Promise<Block> {
    const data = await sql(`select * from blocks where id ='${blockId}'`);
    return data?.[0];
}

export async function insertBlock(
    dataType: "markdown" | "dom", data: string,
    nextID?: BlockId, previousID?: BlockId, parentID?: BlockId
): Promise<IResdoOperations[]> {
    return request('/api/block/insertBlock', { dataType, data, nextID, previousID, parentID });
}

export async function updateBlock(dataType: "markdown" | "dom", data: string, id: BlockId): Promise<IResdoOperations[]> {
    return request('/api/block/updateBlock', { dataType, data, id });
}

export async function deleteBlock(id: BlockId): Promise<IResdoOperations[]> {
    return request('/api/block/deleteBlock', { id });
}

export async function getBlockKramdown(id: BlockId): Promise<IResGetBlockKramdown> {
    return request('/api/block/getBlockKramdown', { id });
}

export async function getChildBlocks(id: BlockId): Promise<IResGetChildBlock[]> {
    return request('/api/block/getChildBlocks', { id });
}

// ======================== 属性 ========================

export async function setBlockAttrs(id: BlockId, attrs: { [key: string]: string }) {
    return request('/api/attr/setBlockAttrs', { id, attrs });
}

export async function getBlockAttrs(id: BlockId): Promise<{ [key: string]: string }> {
    return request('/api/attr/getBlockAttrs', { id });
}

// ======================== SQL ========================

export async function sql(stmt: string): Promise<any[]> {
    return request('/api/query/sql', { stmt });
}

// ======================== 文件 ========================

export async function getFile(path: string, type?: "text" | "json"): Promise<string | object> {
    return new Promise((resolve, reject) => {
        try {
            fetchPost('/api/file/getFile', { path }, (response: any) => {
                const data = type === 'json' ? JSON.parse(response) : response;
                resolve(data);
            });
        } catch (error) {
            reject(error);
        }
    });
}

export async function putFile(path: string, isDir: boolean, file: File | Blob) {
    const form = new FormData();
    form.append('path', path);
    form.append('isDir', isDir.toString());
    form.append('modTime', Math.floor(Date.now()).toString());
    form.append('file', file instanceof File ? file : file instanceof Blob ? file : new Blob());
    return request('/api/file/putFile', form);
}

export async function removeFile(path: string) {
    return request('/api/file/removeFile', { path });
}

// ======================== 导出 ========================

export async function exportMdContent(id: DocumentId): Promise<IResExportMdContent> {
    return request('/api/export/exportMdContent', { id });
}

// ======================== 通知 ========================

export async function pushMsg(msg: string, timeout: number = 7000) {
    return request('/api/notification/pushMsg', { msg, timeout });
}

export async function pushErrMsg(msg: string, timeout: number = 7000) {
    return request('/api/notification/pushErrMsg', { msg, timeout });
}

// ======================== 系统 ========================

export async function version(): Promise<string> {
    return request('/api/system/version', {});
}

export async function currentTime(): Promise<number> {
    return request('/api/system/currentTime', {});
}
