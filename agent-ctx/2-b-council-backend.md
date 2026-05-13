# Task 2-b: AI Council Analysis Backend Route

**Agent**: council-backend
**Status**: Completed

## Summary

Created `/src/app/api/ai/council/route.ts` — the multi-agent editorial council backend route.

## Architecture

The council analysis pipeline has 6 stages:

1. **Input validation** — Accepts `{ projectId, chapterId, agents?, rounds? }`, validates agents against known set
2. **Data loading** — Loads chapter text (truncated to 12000 chars) + all project entities (characters, locations, plotlines, conflicts) as context
3. **Independent analyses** — Each agent (writer/critic/fan/dramatist/psychologist) gets the same content but different Russian-language system prompt
4. **Debate rounds** — Each agent sees other agents' opinions and responds with agreement/disagreement (1-3 rounds)
5. **Arbiter decision** — Final LLM call synthesizes debate into concrete decisions + structured critique JSON
6. **Persistence** — Saves critiques to Critique table (agentMode="council_arbiter") and analysis result to AnalysisResult table (mode="council")

## Key Design Decisions

- **Sequential LLM calls** for simplicity and reliability (vs parallel Promise.all)
- **Debate rounds clamped to 1-3** to prevent runaway API costs
- **Fallback critique** — If arbiter doesn't produce structured JSON, the raw text is saved as a single "suggestion/other" critique
- **Compatible with existing types** — Returns `CouncilResult` shape from `types.ts`, uses `aiApi.councilAnalysis` from `api.ts`
- **Agent mode mapping** — Maps agent keys (writer, critic, etc.) to council_* modes for Critique table

## Files Created/Modified

- **Created**: `/src/app/api/ai/council/route.ts`
- **Appended**: `/home/z/my-project/worklog.md`
