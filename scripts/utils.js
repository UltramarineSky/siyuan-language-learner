import fs from 'fs';
import path from 'node:path';
import http from 'node:http';
import readline from 'node:readline';

export const log = (info) => console.log(`\x1B[36m%s\x1B[0m`, info);
export const error = (info) => console.log(`\x1B[31m%s\x1B[0m`, info);

export const POST_HEADER = {
    "Content-Type": "application/json",
};

export async function myfetch(url, options) {
    return new Promise((resolve, reject) => {
        let req = http.request(url, options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                resolve({ ok: true, status: res.statusCode, json: () => JSON.parse(data) });
            });
        });
        req.on('error', (e) => { reject(e); });
        req.end();
    });
}

export async function getSiYuanDir() {
    let url = 'http://127.0.0.1:6806/api/system/getWorkspaces';
    try {
        let response = await myfetch(url, { method: 'POST', headers: POST_HEADER });
        if (response.ok) {
            let conf = await response.json();
            return conf?.data;
        }
        return null;
    } catch (e) {
        error(`\tPlease make sure SiYuan is running!!!`);
        return null;
    }
}

export async function chooseTarget(workspaces) {
    let count = workspaces.length;
    log(`>>> Got ${count} SiYuan ${count > 1 ? 'workspaces' : 'workspace'}`);
    workspaces.forEach((workspace, i) => { log(`\t[${i}] ${workspace.path}`); });
    if (count === 1) return `${workspaces[0].path}/data/plugins`;
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    let index = await new Promise((resolve) => {
        rl.question(`\tPlease select a workspace[0-${count - 1}]: `, resolve);
    });
    rl.close();
    return `${workspaces[index].path}/data/plugins`;
}

export function cmpPath(path1, path2) {
    path1 = path1.replace(/\\/g, '/');
    path2 = path2.replace(/\\/g, '/');
    if (!path1.endsWith('/')) path1 += '/';
    if (!path2.endsWith('/')) path2 += '/';
    return path1 === path2;
}

export function getThisPluginName() {
    if (!fs.existsSync('./plugin.json')) {
        process.chdir('../');
        if (!fs.existsSync('./plugin.json')) {
            error('Failed! plugin.json not found');
            return null;
        }
    }
    const plugin = JSON.parse(fs.readFileSync('./plugin.json', 'utf8'));
    return plugin?.name || null;
}

export function makeSymbolicLink(srcPath, targetPath) {
    if (!fs.existsSync(targetPath)) {
        fs.symlinkSync(srcPath, targetPath, 'dir');
        log(`Done! Created symlink ${targetPath}`);
        return;
    }
    let isSymbol = fs.lstatSync(targetPath).isSymbolicLink();
    if (!isSymbol) {
        error(`Failed! ${targetPath} already exists and is not a symbolic link`);
        return;
    }
    let existedPath = fs.readlinkSync(targetPath);
    if (cmpPath(existedPath, srcPath)) {
        log(`Good! ${targetPath} is already linked to ${srcPath}`);
    } else {
        error(`Error! Already exists symbolic link ${targetPath}\nBut it links to ${existedPath}`);
    }
}
