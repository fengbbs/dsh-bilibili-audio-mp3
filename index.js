import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const execFileAsync = promisify(execFile)
const SCRIPT = fileURLToPath(new URL('./scripts/export_audio.mjs', import.meta.url))

export const name = 'bilibili-audio-mp3'
export const inject = ['tools']

/**
 * DSH Cordis bundle entry.
 * Registers an agent tool that extracts the audio track of a public Bilibili
 * video and exports it as an ID3-tagged MP3 (or lossless M4A copy).
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const dispose = ctx.tools.register({
    name: 'export_bilibili_audio',
    description:
      'Extract the background music or audio track from a public Bilibili video URL or BV ID and save it as an MP3 (or M4A) file locally. 从B站公开视频链接或BV号提取背景音乐/音频，导出为MP3或M4A文件。',
    parameters: {
      url: {
        type: 'string',
        required: true,
        description: 'Bilibili video URL or BV ID, e.g. https://www.bilibili.com/video/BV... or BV1GoeQ6RExH',
      },
      output_dir: {
        type: 'string',
        required: false,
        description: 'Directory to save the exported audio file. Defaults to the current working directory.',
      },
      format: {
        type: 'string',
        required: false,
        description: 'Output format: mp3 (default) or m4a (lossless copy of the original AAC stream).',
      },
      bitrate: {
        type: 'string',
        required: false,
        description: 'MP3 bitrate, e.g. 128k, 192k (default), 320k.',
      },
    },
    output: {
      schema: { type: 'object' },
      render(_args, value) {
        const ok = value && value.ok !== false
        const text = ok
          ? `音频已导出：${value.output}（时长 ${value.duration || '?'} 秒，${value.size || '?'} bytes）`
          : `导出失败：${(value && value.error) || '未知错误'}`
        return [{ type: 'text', text }]
      },
    },
    async execute({ url, output_dir, format, bitrate }) {
      const args = [SCRIPT, String(url)]
      if (output_dir) args.push('--output-dir', String(output_dir))
      if (format) args.push('--format', String(format))
      if (bitrate) args.push('--bitrate', String(bitrate))

      try {
        const { stdout } = await execFileAsync(process.execPath, args, {
          timeout: 10 * 60 * 1000,
          maxBuffer: 4 * 1024 * 1024,
        })
        const result = JSON.parse(stdout.trim())
        return { content: result }
      } catch (error) {
        const message = (error.stderr && error.stderr.trim()) || error.message || String(error)
        return { content: { ok: false, error: message.slice(-2000) } }
      }
    },
  })

  ctx.on('dispose', dispose)
}
