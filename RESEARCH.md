# Research basis

This file says what the simulation takes from published work, what it changes and what it makes up. Citations, how each was checked and what each does not support are in [docs/bibliography.md](docs/bibliography.md). Most entries were checked against an abstract or a searched full text, not read end to end, and one could not be confirmed.

**The agents are invented.** They borrow ideas from fruit flies. No parameter was fitted to a real fly, and no behaviour has been compared with one. A result here is a fact about this program. It can suggest a question about animals. It cannot answer one.

## Borrowed, and how far

| In the simulation | Idea it comes from | Where it departs |
|---|---|---|
| Memory cells that each sample a few features, few active at once | Kenyon cells of the mushroom body (Caron 2013, Lin 2014) | 128 cells instead of about 2,000. Uniform random wiring, which Zheng 2022 shows is a simplification. One wiring shared by the whole population |
| Learned value as one number | Output neurons that promote approach or avoidance (Aso 2014) | A real fly has 34 output neurons whose effect depends on the combination |
| Reward changes recently active connections | Dopamine-gated plasticity (Hige 2015, Handler 2019) | In flies, learning mostly weakens connections, and order can reverse the sign. Here connections move toward the reward |
| Hunger decides how strongly food memories steer | Krashes 2009 | One hunger value for everything |
| New things attract, repetition dulls | Novelty signals in one compartment (Hattori 2017) | That study measured alerting to odours, not exploration of lights |
| Lights and odours share one memory | Vogt 2014 | Tested in flies with blue and green light. **Learning shapes in this way is our assumption** |
| Coarse vision, one thing attended at a time | Currea 2018, van Swinderen 2011 | Features such as edges and colour are given, not computed from an image |
| Searching around the last food | Kim and Dickinson 2017 | A stored position with noise instead of path integration |
| Inherited attraction to fruit odour | Semmelhack and Wang 2009, Root 2011 | It does not fall at high concentration |
| Genes for learning that evolve, memories that do not | Hinton and Nowlan 1987, Yaeger 1994 | |

## Made up

- **Signals.** Chemicals A, B and C, counted wing pulses and tile presses have no counterpart in fly biology. Real flies use specific pheromones and courtship song. These channels exist so that a convention has something to be made of.
- **Learning by watching food.** Flies copy egg-laying sites (Battesti 2012) and possibly mates. Danchin 2018 reported lasting mate-choice traditions, Thornquist and Crickmore 2019 disputed the evidence, and the authors replied. We know of no evidence that flies learn food signals by watching.
- **Time.** A day lasts four minutes and a life about nine days, so that generations can be seen.

Projects such as NeuroMechFly and FlyGym model the body with physics, FlyWire maps the wiring of one brain, and OpenWorm works toward a whole worm. This project does none of these.

## What would count as communication

| Claim | What it needs here |
|---|---|
| The agents noticed the signal | More approach than in an identical world without it |
| They learned it | The above, plus more than before teaching, or more than a truly random control (Rescorla 1967) |
| An agent's signal carries information | It depends on the agent's state, measured in bits against shuffled data |
| It communicates | Listeners also behave differently because of it. Lowe 2019 shows that the first can hold without the second |
| It is a tradition | It outlasts those who started it, compared with chains where watching is switched off (Horner 2006) |
| It is a language | Not claimed at any level of this project |

Symbol grounding in the sense of Harnad 1990 asks for more than linking a light to food. The strongest statement these experiments allow is that a light came to predict food.

Honest signalling should not be expected by default: among unrelated robots selected as individuals, signalling about food became deceptive (Floreano 2007). Transmission alone can also make signals poorer (Kirby 2008).

## The question of the project

**Can shared signals emerge?** So far agents learn signals from the human and from each other's meals within one generation. The standard brain has not kept one across generations. With a changed brain they learn which place a light stands for, but only from their own meals, not from each other.

**Why does nothing last, and what would make it last?** Watching teaches these agents how good a light is and not how many chose it. A mixed demonstration therefore teaches that both lights are good, and the preference is gone after one handover. More demonstrations, stronger learning and overlapping generations did not change that ([EXPERIMENTS.md](EXPERIMENTS.md#why-a-preference-does-not-survive)). A learner that follows the majority of the neighbours it remembers keeps a preference for ten generations, though it fades, if observers can see both crowds ([EXPERIMENTS.md](EXPERIMENTS.md#a-learner-that-follows-the-majority)). Counting by share instead does not. Danchin 2018 reported such a majority rule in flies, and the evidence is disputed. Here it is written into the brain, so this shows what the rule is good for and not where it comes from.

**How complex must the brain be?** In one sweep, eight memory cells were enough to learn that lights are good. Telling two lights apart passed its criterion from 32.

**Can the human become something the agents recognise?** Agents respond to signals and to a tile that pays. They prefer the light of a person who always brings food over that of one who seldom does, and a rhythm works as well as a colour. They do not tell people apart by place or time of day, and what happens to one light of a person changes nothing about that person's other light. They know signals and have no representation of a sender.

## A possible paper

*From Association to Communication: Investigating Symbol Grounding and Cultural Transmission in Evolving Populations of Drosophila-Inspired Artificial Agents.*

What exists is a deterministic platform with twelve pre-specified tests, eight supported and four not. Before submission it would need:

- registration of the designs before new seeds are run, and more worlds per test, chosen by a power analysis
- a second implementation, or a sweep over the parameters, to show which results depend on tuning
- ablations of the parts that are built in, above all reinforcement by watching
- a majority rule that evolves or is learned. The present one was written in, and its procedure was found on development worlds before it was tested on new ones
