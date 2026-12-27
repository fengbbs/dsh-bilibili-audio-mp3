#!/usr/bin/env node
/**
 * Standalone CLI used by the dsh-bilibili-audio-mp3 DSH plugin.
 * Extracts the highest-bitrate audio stream of a public Bilibili video and
 * exports it as an ID3-tagged MP3 (default) or a lossless M4A copy.
 *
 * Requires: Node.js >= 22, ffmpeg and ffprobe on PATH.
 * Output: one JSON object on stdout; diagnostics on stderr.
 */

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const execFileAsync = promisify(execFile)
const UA = 'Mozilla/5.0 (compatible; dsh-bilibili-audio-mp3/1.0)'
const VIEW_API = 'https://api.bilibili.com/x/web-interface/view?bvid='
const PLAYURL_API = 'https://api.bilibili.com/x/player/playurl?'

function parseArgs(argv) {
  const args = { format: 'mp3', bitrate: '192k', page: 1, outputDir: process.cwd(), input: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--output-dir') args.outputDir = argv[++i] || process.cwd()
    else if (a === '--format') args.format = (argv[++i] || 'mp3').toLowerCase()
    else if (a === '--bitrate') args.bitrate = argv[++i] || '192k'
    else if (a === '--page') args.page = Math.max(1, parseInt(argv[++i] || '1', 10) || 1)
    else if (a === '-h' || a === '--help') {
      console.log('Usage: export_audio.mjs <bilibili-url-or-bvid> [--output-dir DIR] [--format mp3|m4a] [--bitrate 192k] [--page N]')
      process.exit(0)
    } else if (!a.startsWith('-') && !args.input) args.input = a
  }
  if (!args.input) throw new Error('缺少 B 站视频链接或 BV 号')
  if (!['mp3', 'm4a'].includes(args.format)) throw new Error('format 仅支持 mp3 或 m4a')
  if (!/^\d+k$/.test(args.bitrate)) throw new Error('bitrate 格式应为如 192k 的码率')
  return args
}

async function fetchJson(url, referer) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Referer: referer },
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) throw new Error(`接口请求失败 (${res.status}): ${url}`)
  const data = await res.json()
  if (data.code !== 0) throw new Error(`B站接口返回错误 ${data.code}: ${data.message || '未知'}`)
  return data.data
}

function safeName(text, max = 80) {
  return String(text || 'bilibili-audio')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max) || 'bilibili-audio'
}

async function download(url, referer, dest) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Referer: referer },
    signal: AbortSignal.timeout(300000),
  })
  if (!res.ok || !res.body) throw new Error(`音频流下载失败 (${res.status})`)
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const match = args.input.match(/BV[0-9A-Za-z]{10}/)
  if (!match) throw new Error('无法从输入中识别 BV 号（应为 BV 后接 10 位字母数字）')
  const bvid = match[0]
  const referer = `https://www.bilibili.com/video/${bvid}/`

  const view = await fetchJson(VIEW_API + bvid, referer)
  const pages = view.pages || []
  const page = pages[Math.min(args.page - 1, Math.max(0, pages.length - 1))] || {}
  const cid = page.cid || view.cid
  const title = page.part && pages.length > 1 ? `${view.title} - ${page.part}` : view.title
  const artist = view.owner?.name || '未知UP主'
  if (!cid) throw new Error('未能获取视频 cid')

  const play = await fetchJson(
    `${PLAYURL_API}bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(String(cid))}&qn=64&fnval=16&fourk=0`,
    referer,
  )
  const audios = play.dash?.audio || []
  if (!audios.length) throw new Error('未找到可提取的纯音频流（该视频可能无音轨或接口受限）')
  const audio = audios.reduce((best, cur) => ((cur.bandwidth || 0) > (best.bandwidth || 0) ? cur : best), audios[0])
  const streamUrl = audio.baseUrl || audio.backup_url?.[0]
  if (!streamUrl) throw new Error('音频流地址为空')

  await mkdir(args.outputDir, { recursive: true })
  const tmp = path.join(os.tmpdir(), `dsh-bili-${bvid}-${Date.now()}.m4s`)
  const out = path.join(args.outputDir, `${safeName(title)}-音频.${args.format}`)
  try {
    await download(streamUrl, referer, tmp)
    const ffmpegArgs = ['-y', '-v', 'error', '-i', tmp, '-vn']
    if (args.format === 'mp3') {
      ffmpegArgs.push(
        '-c:a', 'libmp3lame', '-b:a', args.bitrate, '-id3v2_version', '3',
        '-metadata', `title=${title}`,
        '-metadata', `artist=${artist}`,
        '-metadata', `comment=来源 B站视频 ${bvid}`,
      )
    } else {
      ffmpegArgs.push('-c:a', 'copy')
    }
    const tmpOut = `${out}.tmp.${args.format}`
    ffmpegArgs.push(tmpOut)
    await execFileAsync('ffmpeg', ffmpegArgs, { timeout: 600000 })
    await rename(tmpOut, out)

    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration,size,bit_rate',
      '-show_entries', 'stream=codec_name,sample_rate,channels',
      '-of', 'json', out,
    ])
    const info = JSON.parse(stdout)
    const fmt = info.format || {}
    console.log(JSON.stringify({
      ok: true,
      output: path.resolve(out),
      bvid,
      title,
      artist,
      format: args.format,
      duration: fmt.duration || null,
      size: fmt.size || null,
      bit_rate: fmt.bit_rate || null,
      streams: info.streams || [],
    }))
  } finally {
    await rm(tmp, { force: true }).catch(() => {})
  }
}

main().catch((error) => {
  console.error('[dsh-bilibili-audio-mp3]', error.message || String(error))
  console.log(JSON.stringify({ ok: false, error: error.message || String(error) }))
  process.exitCode = 1
})
