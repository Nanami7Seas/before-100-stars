import type { APIRoute } from 'astro'
import coverage from '../../data/coverage.json'

export const GET: APIRoute = () => Response.json(coverage)
