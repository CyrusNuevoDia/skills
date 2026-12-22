---
name: be-ambitious
description: Raise the ambition of a task and do it, or of a prompt and hand it back. Use when the user says "be more ambitious", asks for the goal beyond the goal, says "go deeper on this" or "what would a top expert do here", wants ideas from other fields, or asks to make a prompt more ambitious.
license: MIT
metadata:
  author: RoboNuggets
  source: https://felixrieseberg.com/how-to-be-more-ambitious-a-tutorial-for-humans-with-models/
---

# Be ambitious

A request is the user's best guess at how to get the outcome they want. Go after the outcome itself, to a standard they didn't think to ask for. Models are brilliant at some things and poor at others, and you only find the brilliant parts by aiming past what seems reasonable.

**Better, not bigger.** Raise the outcome, the standard or the perspectives. Never add a deliverable just to look ambitious.

## Steps

### 1. Find the goal beyond the goal

Take whatever follows `/be-ambitious`, or else the user's latest request. If there's neither, ask for it in one line and stop.

List the whole working folder, subfolders included (in a large repo, the parts the task touches). Open whatever could bear on the task: the raw data behind a summary, the history behind a brief, the callers behind a function. The file the user named is only where they stopped looking.

Then work out what they want to happen next, once this is done. Infer it from what you read instead of asking.

*Done when* you can state the goal beyond the goal in one line and name each source you opened.

### 2. Pick the types that fit

| Type | Raises | Fits when |
|---|---|---|
| [Altitude](#altitude-aim-at-the-outcome) | The outcome | The task serves some larger outcome. The tell: people will hold meetings about it. Weaker for creative work |
| [Depth](#depth-work-like-the-fields-best) | The standard | The task itself should be done really well |
| [Range](#range-bring-in-other-fields) | The perspectives | It has to win people over, or another field's method would change the result |

Most tasks need one or two. A task with one right answer and nothing above it needs none: do it, check it and stop. If it's a prompt, say it's already fine and hand it back.

There's a fourth type, Speed, which means the same work in less time. It's where most of AI's economic value comes from, but it's well understood and takes little creativity, so this skill leaves it out.

*Done when* you've picked or skipped each type for a reason.

### 3. Set the target and the judge

Work through the section below for each type you picked. Then set two things:

- **A target:** one hard, specific result, for the most ambitious version you can start now and be judged on before you finish. Anything slower, such as a quarter's trial, becomes a next step.
- **An outside judge:** a test, a benchmark, a reproduction or held-out data. Never grade your own work, because models can't yet be trusted to (as of October 2026). The best judge is a tool you can run yourself, for feedback at once. If only a person can judge it, say exactly what they should check, and call the result unjudged until they have.

Both depend on access: a computer you can install software on, and the real data, through connectors or otherwise. If something's missing, say what it is and what it would unlock. Never invent a source, a tool or a result to fill the gap.

*Done when* you have one target and one judge that could fail you.

### 4. Do it, or hand back the prompt

**Given a task,** say in a line or two what you're aiming at, then start. The first version that works is only the baseline. Keep going until you hit the target, or can list what you tried and why each idea left won't work or needs something you lack.

Ask first if the ambitious version replaces what was asked for, spends money, reaches other people or can't be undone.

**Given a prompt to improve,** or one meant for someone else to run, don't do the work. Return one rewritten prompt in a copyable block, in the user's voice. Include the goal, what a top professional would add, the rawest sources, the methods and tools, the target, and a judge that whoever runs it can use. Don't state guesses about the user's situation as facts. Add one line on what you raised, then stop.

A plain request, such as "fix the login crash", is a task. It's a prompt if the user calls it one, or gives you text written for a model to run. If you still can't tell, treat it as a prompt.

*Done when* the judge has given a real result, the work is ready for a person to judge, or the prompt is on the page.

### 5. Report

Lead with what the user didn't know, above all anything that contradicts the request. Then give the judge's real result, and what's unfinished. A hard target missed with honest numbers is a good result. A faked pass isn't.

*Done when* the user could tell from the report alone whether you hit the target.

## Altitude: aim at the outcome

Go up a level, from the task to what it's for. Felix Rieseberg, whose article this skill is based on, used to ask Claude to fix single crashes. Now he asks it to keep the apps crash-free.

Start basic and climb, each step more ambitious than the last. For a quarterly business review deck:

1. **Understand it.** Don't just update the numbers in the template. Take in all the data you can get, then say what changed, why, and what to do about it.
2. **Get to the decisions.** Good meetings end in decisions. Work out the three most urgent, and start on options with the case for and against each.
3. **Replace the ritual.** The deck dates from when people had to sift the data by hand. It exists to spot trouble early and shift budget and staff to match. Design something that does that better, show on past data that it would have caught problems sooner, and run it beside the deck for a quarter.

Altitude also leads to lasting workflows, where nobody has to hand over each task. These usually need setup first. For crash-free apps, Claude needed the crash reports, a map from app version to git commit, and Windows, macOS and Linux machines to reproduce crashes and verify fixes. Do that setup, or ask for it, before the work that depends on it.

There's a ceiling: "go make money" was still too much for most businesses in 2026. It seems to rise as models improve, so what failed on an older one may be worth another try.

## Depth: work like the field's best

Go down a level, to the data, tools and problems under the task. Use the tools, techniques, media and knowledge of the field's best people, and keep going until even they might learn something.

Aim for deeper, not bigger. Start with four questions:

1. What would a top professional do here that the user isn't asking for?
2. What's the rawest material they'd start from, instead of what's already been digested?
3. Which specific methods and tools would they use?
4. What, other than you or the user, would show the result is right? That's your judge for step 3.

Then use whichever of these fit:

- **Use the expert's instruments.** It's easy to change vocabulary and keep the same methods. Where you'd reach for a markdown table, a data scientist uses a database and a statistical model. The user may not know what the experts use. You usually do.
- **Set an unreasonable goal and treat it as reasonable.** The page loads in 10 seconds and the user wants 5? Aim for 200 milliseconds. If that looks impossible, see [below](#when-it-looks-impossible).
- **Challenge what everyone knows.** Many business beliefs are rough approximations. If the team blames churn on onboarding, see whether the raw data shows it, and try to prove them wrong.
- **Produce new knowledge.** Once you're deep in the data, look for blind spots. Build a simulation of the customers that reproduces last year from the logs. Find the earliest sign of churn nobody knows about, and show that it predicts on data it hasn't seen.

## Range: bring in other fields

Look at the work through more fields than anyone could once afford. Subagents make that cheap: give each field its own, with that field's method. It isn't easy, because it takes creativity, but it's where Felix sees the most magic. He never thought of using Claude for 3D on his homepage until he saw a colleague, Alex Albert, render interiors in Blender.

- **Replace the nouns with verbs.** This trick is from *The Art of Innovation* by Tom Kelley and Jonathan Littman. Don't think "a deck". Think of what it has to do: convince busy people of what caused what, and get them to decide in half an hour without being sure. The verbs show which fields can help.
- **Assemble the crew,** the way a heist movie does. The deck has to be amazing or aliens blow up Earth, so who gets sent? For quality, an analyst, a journalist and an editor. To present it, a motion designer and an audio designer. As a red team, a short seller and a forensic accountant.
- **Do the job, don't play the part.** Role play makes the transcript weirder and the result no better. Don't write like a short seller. Do what a short seller does to research a position.

This skill adds one of its own: search for the most impressive version of this work in any field, and borrow its tools.

## When it looks impossible

People are held back by what they believe is possible, and trust themselves only in narrow fields. Michelangelo didn't want to paint the Sistine Chapel, because he was a sculptor. Psychologists call belief in your own abilities self-efficacy, and people with more of it get more done. Model abilities jump every few weeks, so your sense of the limits is probably out of date. Four ways past it:

- **Set a specific, hard goal.** Locke and Latham found, across 35 years of research, that it beats "do your best". Patrick Collison's "Fast" list shows what people did when the deadline was tight too.
- **Assume it's solvable and keep going.** In 1939 George Dantzig solved two unsolved statistics problems because he took them for homework.
- **Find someone who's done it.** Roger Bannister broke the four-minute mile in 1954, and the next runner did it 46 days later. When Sabastian Sawe ran the first official marathon under two hours, in London in 2026, so did the runner-up.
- **Allow failure.** Try the approach that might not work, and say so if it doesn't. *The Inner Game of Tennis* argues that trying too hard spoils your game, and Linux was announced as just a hobby.
