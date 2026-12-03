// Vercel serverless entry: the whole NestJS API runs as this one function.
// vercel.json sends every /api/* request here; Nest routes it by its original path.
import { createApp } from '../backend/dist/app.factory.js'

let server

export default async function handler(req, res) {
  // Build the app once per function instance and reuse it for later requests.
  server ??= createApp()
    .then(async (app) => {
      await app.init()
      return app.getHttpAdapter().getInstance()
    })
    .catch((error) => {
      server = undefined
      throw error
    })
  const express = await server
  return express(req, res)
}
