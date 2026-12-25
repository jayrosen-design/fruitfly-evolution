# Bibliography

Every entry was checked against a web page on 2026-12-25. The "Checked" note says which one, because the depth of checking differs:

- **PubMed record** means the citation and abstract were read from the PubMed record (served through Europe PMC). The full paper was not read.
- **Full text** means the specific claims below were also looked up in the open-access text. The papers were searched for those claims, not read end to end.
- All DOIs were confirmed to resolve through doi.org. Several publisher sites (Springer Nature, Elsevier, ACM, APA) refused automated access, so those entries rest on PubMed, Crossref or an author-hosted copy instead of the publisher's own page.

"Limit" marks what the source does not support. Sentences beginning "For the model" are our reading, not the authors' claim.

Entries flagged **(not confirmed)** could not be checked against the work itself.

## Fly neuroscience

### Connectome and mushroom body coding

- **Dorkenwald, S., Matsliah, A., Sterling, A. R., Schlegel, P., Yu, S.-C., McKellar, C. E., et al., Seung, H. S., Murthy, M., & FlyWire Consortium (2024).** Neuronal wiring diagram of an adult brain. *Nature*, 634(8032), 124–138. https://doi.org/10.1038/s41586-024-07558-y
  - **What it reports:** A reconstruction of one adult female brain with 139,255 proofread neurons and 54.5 million chemical synapses between them (the abstract rounds this to 5 × 10⁷; about 130 million synapses were detected in total). Limit: it is a single animal, it omits electrical synapses, and the authors' own analyses count a connection only at five or more synapses, so it gives wiring, not synaptic strengths or learning rules.
  - Checked: PubMed record; full text (PMC11446842); flywire.ai.

- **Caron, S. J. C., Ruta, V., Abbott, L. F., & Axel, R. (2013).** Random convergence of olfactory inputs in the *Drosophila* mushroom body. *Nature*, 497(7447), 113–117. https://doi.org/10.1038/nature12063
  - **What it reports:** Tracing the inputs to 200 Kenyon cells found that each combines a different, apparently random set of glomeruli, with 2 to 11 dendritic claws per cell (average 7). Limit: glomeruli are not sampled equally, since the two most frequent (DA1 and DC3) each supply 5.1% of connections; uniform random wiring is therefore a simplification.
  - Checked: PubMed record; full text (PMC4148081).

- **Zheng, Z., Li, F., Fisher, C., Ali, I. J., Sharifi, N., Calle-Schuler, S., et al., & Bock, D. D. (2022).** Structured sampling of olfactory input by the fly mushroom body. *Current Biology*, 32(15), 3334–3349.e6. https://doi.org/10.1016/j.cub.2022.06.031
  - **What it reports:** Added because it qualifies Caron et al. Electron-microscopy mapping found that mainly food-responsive projection neuron types converge on the same Kenyon cells more often than chance. In simulation this observed network discriminated odours worse than a random one, except when all signal flowed through those food-responsive types.
  - Checked: PubMed record.

- **Lin, A. C., Bygrave, A. M., de Calignon, A., Lee, T., & Miesenböck, G. (2014).** Sparse, decorrelated odor coding in the mushroom body enhances learned odor discrimination. *Nature Neuroscience*, 17(4), 559–568. https://doi.org/10.1038/nn.3660
  - **What it reports:** Kenyon cells excite the inhibitory APL neuron, which inhibits them in return. Breaking this loop made odour responses less sparse and more correlated, and stopped flies learning to tell similar odours apart, while dissimilar odours were unaffected. Limit: the often-quoted figure of about 5–10% of Kenyon cells responding to an odour appears in this paper's introduction, credited to earlier work.
  - Checked: PubMed record; full text (PMC4000970).

- **Aso, Y., Sitaraman, D., Ichinose, T., Kaun, K. R., Vogt, K., Belliart-Guérin, G., et al., Tanimoto, H., & Rubin, G. M. (2014).** Mushroom body output neurons encode valence and guide memory-based action selection in *Drosophila*. *eLife*, 3, e04580. https://doi.org/10.7554/eLife.04580
  - **What it reports:** About 2,000 Kenyon cells converge onto 34 output neurons of 21 types, and optogenetically activating these outputs causes attraction or avoidance depending on type. Limit: effects were combinatorial, and the authors propose that the whole ensemble represents valence, so one "good" and one "bad" output unit is a reduction of the finding.
  - Checked: PubMed record; full text (PMC4273436).

### Novelty, plasticity and motivation

- **Hattori, D., Aso, Y., Swartz, K. J., Rubin, G. M., Abbott, L. F., & Axel, R. (2017).** Representations of novelty and familiarity in a mushroom body compartment. *Cell*, 169(5), 956–969.e17. https://doi.org/10.1016/j.cell.2017.04.028
  - **What it reports:** Output neurons of the α′3 compartment respond strongly to a new odour and are rapidly suppressed when it repeats. The suppression is specific to that odour, lasts more than 20 minutes, recovers within an hour, and depends on the compartment's dopamine neuron. Limit: the behaviour measured was an alerting response (interrupted grooming), not exploration, and the evidence is for odours.
  - Checked: PubMed record; full text (PMC5806120).

- **Handler, A., Graham, T. G. W., Cohn, R., Morantte, I., Siliciano, A. F., Zeng, J., Li, Y., & Ruta, V. (2019).** Distinct dopamine receptor pathways underlie the temporal sensitivity of associative learning. *Cell*, 178(1), 60–75.e19. https://doi.org/10.1016/j.cell.2019.05.040
  - **What it reports:** Whether an odour comes before or after dopamine reinforcement determines whether the association is written or reversed, trial by trial, with matching synaptic depression or potentiation through two receptors, DopR1 and DopR2. This supports a learning rule whose sign depends on event order.
  - Checked: PubMed record; full text (PMC9012144).

- **Hige, T., Aso, Y., Modi, M. N., Rubin, G. M., & Turner, G. C. (2015).** Heterosynaptic plasticity underlies aversive olfactory learning in *Drosophila*. *Neuron*, 88(5), 985–998. https://doi.org/10.1016/j.neuron.2015.11.003
  - **What it reports:** Pairing an odour with activation of specific dopamine neurons caused odour-specific long-term depression at the mushroom body output (roughly a 90% drop in synaptic current in the γ1pedc compartment), and the effect stayed within the compartment. Limit: here dopamine before odour produced no change, whereas Handler et al. report reversal, so a symmetrical "backward" rule is not general across compartments and protocols.
  - Checked: PubMed record; full text (PMC4674068).

- **Krashes, M. J., DasGupta, S., Vreede, A., White, B., Armstrong, J. D., & Waddell, S. (2009).** A neural circuit mechanism integrating motivational state with memory expression in *Drosophila*. *Cell*, 139(2), 416–427. https://doi.org/10.1016/j.cell.2009.08.035
  - **What it reports:** Hunger controls whether a food memory is expressed. Blocking six dopaminergic neurons revealed the memory in fed flies, and stimulating them suppressed it in hungry flies. This supports a hunger gate on the output of appetitive memory, separate from the stored association.
  - Checked: PubMed record; full text (PMC2780032). The PubMed record lists "DasGupta S" twice; it is given once here.

### Innate behaviour and foraging

- **Kim, I. S., & Dickinson, M. H. (2017).** Idiothetic path integration in the fruit fly *Drosophila melanogaster*. *Current Biology*, 27(15), 2227–2238.e3. https://doi.org/10.1016/j.cub.2017.06.026
  - **What it reports:** Hungry flies that find a food drop repeatedly leave and return to it, even without visual, olfactory or pheromonal cues, and keep searching the original spot after the food is moved. A random search model built from their measured movement did not reproduce this, so the authors favour path integration from self-motion. Limit: this is local search around one food site, not evidence for a map or long-range homing.
  - Checked: PubMed record.

- **Semmelhack, J. L., & Wang, J. W. (2009).** Select *Drosophila* glomeruli mediate innate olfactory attraction and aversion. *Nature*, 459(7244), 218–223. https://doi.org/10.1038/nature07983
  - **What it reports:** Attraction to cider vinegar depends mainly on two of the glomeruli it activates, DM1 and VA2. A higher concentration recruits one more, DM5, which makes vinegar less attractive. For the model: innate attraction can be hard-wired to a few channels, but it should not simply rise with concentration.
  - Checked: PubMed record; full text (PMC2702439).

- **Root, C. M., Ko, K. I., Jafari, A., & Wang, J. W. (2011).** Presynaptic facilitation by neuropeptide signaling mediates odor-driven food search. *Cell*, 145(1), 133–144. https://doi.org/10.1016/j.cell.2011.02.008
  - **What it reports:** Starvation raises sNPF-receptor expression in olfactory neurons, which strengthens their output and food search; low insulin signalling drives the change. Limit: the boost applied to some glomeruli (DM1, DM2, DM4) and not others (VA3, VM2), so one hunger gain applied to every odour overstates the finding.
  - Checked: PubMed record; full text (PMC3073827).

### Social learning

- **Battesti, M., Moreno, C., Joly, D., & Mery, F. (2012).** Spread of social information and dynamics of social transmission within *Drosophila* groups. *Current Biology*, 22(4), 309–313. https://doi.org/10.1016/j.cub.2011.12.050
  - **What it reports:** Naive females came to prefer the same egg-laying medium as trained demonstrators after interacting with them, even when the interaction took place on plain agar. Limit: the behaviour is egg-laying site choice in females; it does not show that flies copy foraging locations or techniques.
  - Checked: PubMed record.

- **Danchin, E., Nöbel, S., Pocheville, A., Dagaeff, A.-C., Demay, L., Alphand, M., Ranty-Roby, S., van Renssen, L., Monier, M., Gazagne, E., Allain, M., & Isabel, G. (2018).** Cultural flies: Conformist social learning in fruitflies predicts long-lasting mate-choice traditions. *Science*, 362(6418), 1025–1030. https://doi.org/10.1126/science.aat1590
  - **What it reports:** Flies copy observed mate choices with a bias towards the majority, and a transmission-chain experiment fits a model in which local preferences persist. Limit: the claim of lasting traditions is disputed (next two entries) and should be cited as contested.
  - Checked: PubMed record.

- **Thornquist, S. C., & Crickmore, M. A. (2019).** Comment on "Cultural flies: Conformist social learning in fruitflies predicts long-lasting mate-choice traditions". *Science*, 366(6462), eaaw8012. https://doi.org/10.1126/science.aaw8012
  - **What it reports:** Argues that the Danchin et al. results may come from systematic experimental error, and that even real mate copying would be unlikely to produce lasting culture in the wild.
  - Checked: PubMed record.

- **Pocheville, A., Nöbel, S., Isabel, G., & Danchin, E. (2019).** Response to Comment on "Cultural flies: Conformist social learning in fruitflies predicts long-lasting mate-choice traditions". *Science*, 366(6462), eaaw9549. https://doi.org/10.1126/science.aaw9549
  - **What it reports:** The original group says the comment rests on analysis mistakes, supplies corrections, and restates its conclusion.
  - Checked: PubMed record.

### Vision and attention

- **Currea, J. P., Smith, J. L., & Theobald, J. C. (2018).** Small fruit flies sacrifice temporal acuity to maintain contrast sensitivity. *Vision Research*, 149, 1–8. https://doi.org/10.1016/j.visres.2018.05.007
  - **What it reports:** The angle between neighbouring eye facets was about 4.5° in large-eyed flies and 5.5° in small-eyed ones, with about 978 versus 540 facets. Behavioural spatial acuity was 0.126 versus 0.118 cycles per degree. For the model: this justifies coarse vision, with one resolvable light-dark cycle spanning about 8°.
  - Checked: PubMed record.

- **Juusola, M., Dau, A., Song, Z., Solanki, N., Rien, D., Jaciuch, D., Dongre, S. A., Blanchard, F., de Polavieja, G. G., Hardie, R. C., & Takalo, J. (2017).** Microsaccadic sampling of moving image information provides *Drosophila* hyperacute vision. *eLife*, 6, e26117. https://doi.org/10.7554/eLife.26117
  - **What it reports:** Photoreceptors resolved moving dots closer together than the average 4.5° facet spacing, and flies turned in response to stripe patterns finer than that spacing. Limit on the entry above: treating facet spacing as a hard limit probably understates what flies see when they or the target are moving.
  - Checked: PubMed record; full text (PMC5584993).

- **van Swinderen, B. (2007).** Attention-like processes in *Drosophila* require short-term memory genes. *Science*, 315(5818), 1590–1593. https://doi.org/10.1126/science.1137931
  - **What it reports:** Brain recordings during visual novelty showed attention-like activity with a consistent time course, altered in the short-term memory mutants *dunce* and *rutabaga*. This supports linking selection among stimuli with short-term memory. Limit: the paper says "attention-like".
  - Checked: PubMed record.

- **van Swinderen, B. (2011).** Attention in *Drosophila*. *International Review of Neurobiology*, 99, 51–85. https://doi.org/10.1016/B978-0-12-387003-2.00003-3
  - **What it reports:** A review arguing that attention in flies has to be defined by operational and behavioural measures, such as suppression of competing stimuli, because fly and human brains are built so differently. Useful for wording any "attention" mechanism as stimulus competition.
  - Checked: PubMed record.

- **Vogt, K., Schnaitmann, C., Dylla, K. V., Knapek, S., Aso, Y., Rubin, G. M., & Tanimoto, H. (2014).** Shared mushroom body circuits underlie visual and olfactory memories in *Drosophila*. *eLife*, 3, e02395. https://doi.org/10.7554/eLife.02395
  - **What it reports:** Visual and odour memories, both rewarded and punished, use the same subsets of dopamine neurons and distinct but partly overlapping Kenyon cells, with the γ lobe required for the visual ones. This supports one associative module shared across senses. Limit: the visual cues were blue and green light, so it does not cover shape or object learning.
  - Checked: PubMed record; full text (PMC4135349).

## Embodied / whole-organism simulation projects

- **Lobato-Rios, V., Ramalingasetty, S. T., Özdil, P. G., Arreguit, J., Ijspeert, A. J., & Ramdya, P. (2022).** NeuroMechFly, a neuromechanical model of adult *Drosophila melanogaster*. *Nature Methods*, 19(5), 620–627. https://doi.org/10.1038/s41592-022-01466-7
  - **What it reports:** A physics-based fly body with muscle models and neural controllers, used to replay recorded walking and grooming, estimate unmeasured torques and contact forces, and optimise gaits for speed and stability. Limit: it addresses motor control, not learning, memory or social behaviour.
  - Checked: PubMed record.

- **Wang-Chen, S., Stimpfling, V. A., Lam, T. K. C., Özdil, P. G., Genoud, L., Hurtak, F., & Ramdya, P. (2024).** NeuroMechFly v2: simulating embodied sensorimotor control in adult *Drosophila*. *Nature Methods*, 21(12), 2353–2362. https://doi.org/10.1038/s41592-024-02497-y
  - **What it reports:** Adds vision, smell, ascending motor feedback, rough terrain and leg adhesion, with demonstrations of path integration, odour plume navigation, fly-following through a connectome-constrained visual network, and navigation trained by reinforcement learning. For the model: this is the reference for physical realism that a browser simulation does not attempt.
  - Checked: PubMed record.

- **FlyGym (software; Neuroengineering Laboratory, EPFL).** Documentation: https://neuromechfly.org/2.1.1/ (1.x documentation: https://gymnasium.neuromechfly.org/)
  - **What it reports:** FlyGym is the Python library for NeuroMechFly. The site says a rewritten FlyGym 2.x was released in April 2026, is not backward compatible and lacks some 1.x features; the 1.x code now lives in `flygym-gymnasium`. State which version any comparison refers to, because "NeuroMechFly v2" (the paper) and "FlyGym 2.x" (the software) are different things.
  - Checked: project documentation site. The GitHub repository was not opened.

- **Sarma, G. P., Lee, C. W., Portegys, T., Ghayoomie, V., Jacobs, T., Alicea, B., et al., & Larson, S. D. (2018).** OpenWorm: overview and recent advances in integrative biological simulation of *Caenorhabditis elegans*. *Philosophical Transactions of the Royal Society B*, 373(1758), 20170382. https://doi.org/10.1098/rstb.2017.0382. Project site: https://openworm.org/
  - **What it reports:** An overview (published as an opinion piece) of an open project combining a body and fluid model, Sibernetic, with a nervous system model, c302. The authors say that even for 302 neurons, simple crawling and swimming "remain unexplained". That is a strong reason not to claim that a wiring diagram alone yields behaviour.
  - Checked: PubMed record; full text (PMC6158220); project site.

## Artificial life, evolution, learning, language

### Learning rules and controls

- **Rescorla, R. A., & Wagner, A. R. (1972).** A theory of Pavlovian conditioning: Variations in the effectiveness of reinforcement and nonreinforcement. In A. H. Black & W. F. Prokasy (Eds.), *Classical Conditioning II: Current Research and Theory* (pp. 64–99). New York: Appleton-Century-Crofts. No DOI found. **(not confirmed)**
  - **What it reports (from Sutton & Barto, 2018, section 14.2.2, not from the chapter):** Associative strength changes in proportion to the gap between the outcome and the summed prediction of all cues present, which explains blocking. Limit: it is a trial-level model that says nothing about timing within a trial, and it leaves the mapping from strength to behaviour unspecified.
  - Checked: no copy of the chapter could be opened. Title, editors, publisher and pages 64–99 match Sutton & Barto's reference list. A search summary of one R package vignette gave pages 64–69, which is probably a typo.

- **Sutton, R. S., & Barto, A. G. (2018).** *Reinforcement Learning: An Introduction* (2nd ed.). Cambridge, MA: MIT Press. ISBN 9780262039246. http://incompleteideas.net/book/the-book-2nd.html
  - **What it reports:** Chapter 12 defines an eligibility trace as a short-term memory that is bumped when a weight takes part in a prediction and then fades, so a later error can still credit it. Section 13.3 presents REINFORCE and warns that it may have high variance and learn slowly. Chapter 14 relates these methods to animal conditioning.
  - Checked: authors' book page and the full PDF hosted there.

- **Williams, R. J. (1992).** Simple statistical gradient-following algorithms for connectionist reinforcement learning. *Machine Learning*, 8(3–4), 229–256. https://doi.org/10.1007/BF00992696
  - **What it reports:** Introduces the REINFORCE algorithms, which adjust the weights of stochastic units along the gradient of expected reward without computing that gradient explicitly. Limit: the result covers immediate-reward tasks and "certain limited forms" of delayed reward, and it is a machine-learning rule, not a claim about fly synapses.
  - Checked: Crossref record; abstract in a [course-hosted copy of the paper](https://people.cs.umass.edu/~barto/courses/cs687/williams92simple.pdf).

- **Rescorla, R. A. (1967).** Pavlovian conditioning and its proper control procedures. *Psychological Review*, 74(1), 71–80. https://doi.org/10.1037/h0024109
  - **What it reports:** Argues that contingency between cue and outcome, not mere pairing, produces conditioning, and proposes the "truly random control", in which the two occur independently in time. For the model: a learning claim should be tested against agents that get the same cues and rewards with no contingency between them.
  - Checked: PubMed and Crossref records; content from the author's own [1983 commentary on the paper](https://garfield.library.upenn.edu/classics1983/A1983RM10600001.pdf). The article itself was not opened.

### Evolution and artificial ecosystems

- **Hinton, G. E., & Nowlan, S. J. (1987).** How learning can guide evolution. *Complex Systems*, 1(3), 495–502. https://www.complex-systems.com/abstracts/v01_i03_a06/
  - **What it reports:** In a simulation with 20 genes and a single good network, organisms that learned within their lifetime evolved the solution, while evolution without learning never found it, although nothing learned was inherited. Limit: the authors call the case "extreme (and unrealistic)", and there was little pressure to fix the last few genes because learning filled them in.
  - Checked: journal abstract page; full text on the [first author's site](https://www.cs.toronto.edu/~hinton/absps/evolution.htm).

- **Stanley, K. O., Clune, J., Lehman, J., & Miikkulainen, R. (2019).** Designing neural networks through neuroevolution. *Nature Machine Intelligence*, 1(1), 24–35. https://doi.org/10.1038/s42256-018-0006-z
  - **What it reports:** A review of evolving neural networks, including their architectures, hyperparameters and learning rules, and of the value of novelty and diversity in a population. Limit: the authors describe it as an account of their own interests, not a neutral history, and it concerns engineering methods, not biological evolution.
  - Checked: Crossref record; first page of a [third-party copy of the published PDF](https://www.gwern.net/doc/reinforcement-learning/model-free/2019-stanley.pdf).

- **Yaeger, L. S. (1994).** Computational genetics, physiology, metabolism, neural systems, learning, vision, and behavior, or PolyWorld: Life in a new context. In C. G. Langton (Ed.), *Artificial Life III* (pp. 263–298). Addison-Wesley. Author's copy: http://shinyverse.org/larryy/Yaeger.ALife3.pdf
  - **What it reports:** Agents with evolved neural networks, Hebbian learning, vision and metabolism develop strategies the author did not program, including food seeking and several recurring "species". Limits: an ad hoc fitness function was used until a population could sustain itself, and although agents could signal by lighting up, the author says no evidence of communication had been "found nor sought".
  - Checked: author's project page (for the citation) and full text. Some indexes date the volume 1993.

- **Reynolds, C. W. (1987).** Flocks, herds, and schools: A distributed behavioral model. *Computer Graphics*, 21(4) (SIGGRAPH '87 Proceedings), 25–34. https://doi.org/10.1145/37402.37406
  - **What it reports:** Realistic flocking arises when each simulated bird follows simple rules based on its local view, with no scripted paths. Limit: the work comes from computer animation and shows that local rules are sufficient, not that real animals use them. For the model: grouping alone is not evidence of learning or communication.
  - Checked: Crossref record; [author's page](https://www.red3d.com/cwr/papers/1987/boids.html). The proceedings version has a second DOI, 10.1145/37401.37406.

### Emergent communication and grounding

- **Foerster, J. N., Assael, Y. M., de Freitas, N., & Whiteson, S. (2016).** Learning to communicate with deep multi-agent reinforcement learning. *Advances in Neural Information Processing Systems*, 29. https://proceedings.neurips.cc/paper_files/paper/2016/hash/c7635bfd99248a2cdef8249ef7bfbef4-Abstract.html (arXiv: https://arxiv.org/abs/1605.06676)
  - **What it reports:** Agents learned communication protocols by two methods, RIAL (deep Q-learning) and DIAL (passing error gradients through the channel). Limit: agents maximised a shared reward and DIAL relies on centralised training, so this does not show signalling arising among self-interested individuals.
  - Checked: NeurIPS proceedings page; arXiv record. NeurIPS lists the second author as Ioannis Alexandros Assael.

- **Lazaridou, A., & Baroni, M. (2020).** Emergent multi-agent communication in the deep learning era. arXiv:2006.02419. https://arxiv.org/abs/2006.02419
  - **What it reports:** A survey of language emergence among deep-network agents, covering both what it may say about human language evolution and its use in building cooperative systems.
  - Checked: arXiv record (abstract only). It lists no journal version, so cite it as a preprint.

- **Lowe, R., Foerster, J., Boureau, Y.-L., Pineau, J., & Dauphin, Y. (2019).** On the pitfalls of measuring emergent communication. *Proceedings of the 18th International Conference on Autonomous Agents and Multiagent Systems (AAMAS 2019)*, 693–701. https://arxiv.org/abs/1903.05168 (DOI: https://doi.org/10.65109/KNVJ7743)
  - **What it reports:** Agents' messages can carry information about their next action ("positive signaling") while having no effect on any listener ("positive listening"). For the model: a correlation between signals and context is not enough to claim communication; listeners must behave differently when signals are removed or changed.
  - Checked: arXiv record and full text; Crossref record for pages.

- **Harnad, S. (1990).** The symbol grounding problem. *Physica D: Nonlinear Phenomena*, 42(1–3), 335–346. https://doi.org/10.1016/0167-2789(90)90087-6 (arXiv: https://arxiv.org/abs/cs/9906002)
  - **What it reports:** Argues that symbols defined only by other symbols have no intrinsic meaning, and proposes grounding them in sensory representations and learned or innate category detectors. Limit: this is a theoretical argument with a sketched solution, so linking a signal to a percept meets only part of the proposal.
  - Checked: Crossref record; arXiv record by the author.

- **Steels, L. (2015).** *The Talking Heads experiment: Origins of words and meanings* (Computational Models of Language Evolution 1). Berlin: Language Science Press. https://langsci-press.org/catalog/book/49
  - **What it reports:** Describes an experiment run in 1999–2001 in which embodied agents built a new shared vocabulary by playing language games about real scenes. Limit: the agents were given the game, and humans could take part and influence the language, so it does not show communication arising without a built-in protocol.
  - Checked: publisher's book page (description only).

- **Floreano, D., Mitri, S., Magnenat, S., & Keller, L. (2007).** Evolutionary conditions for the emergence of communication in robots. *Current Biology*, 17(6), 514–519. https://doi.org/10.1016/j.cub.2007.01.058
  - **What it reports:** Signalling about food evolved readily when robot colonies were genetically similar and selection acted on the colony. With unrelated robots under individual selection, deceptive signalling evolved and colony performance fell. For the model: relatedness and the level of selection should be explicit settings, and honest signalling should not be expected by default.
  - Checked: PubMed record.

### Cultural transmission

- **Kirby, S., Cornish, H., & Smith, K. (2008).** Cumulative cultural evolution in the laboratory: An experimental approach to the origins of structure in human language. *Proceedings of the National Academy of Sciences*, 105(31), 10681–10686. https://doi.org/10.1073/pnas.0707835105
  - **What it reports:** Artificial languages passed along chains of 10 human learners became easier to learn and more structured without anyone intending it. Limit: in the first experiment this came with a collapse from 27 distinct words to between 2 and 5; words stayed numerous only when the experimenters filtered out ambiguous ones, standing in for a need to communicate. For the model: transmission alone may simplify signals instead of enriching them.
  - Checked: PubMed record; full text (PMC2504810). A 2017 correction concerns the supporting information (https://doi.org/10.1073/pnas.1702129114).

- **Horner, V., Whiten, A., Flynn, E., & de Waal, F. B. M. (2006).** Faithful replication of foraging techniques along cultural transmission chains by chimpanzees and children. *Proceedings of the National Academy of Sciences*, 103(37), 13878–13883. https://doi.org/10.1073/pnas.0606015103
  - **What it reports:** Two ways of opening the same food box (lift or slide the door) were passed faithfully along chains of six and five chimpanzees, with similar results in children. Three of six chimpanzees with no model also opened it (two by lifting, one by sliding), which is why the design needs both a no-model group and two alternative actions. For the model: this is a template for testing transmission, not evidence about flies.
  - Checked: PubMed record; full text (PMC1564214).

- **Whiten, A., Horner, V., & de Waal, F. B. M. (2005).** Conformity to cultural norms of tool use in chimpanzees. *Nature*, 437(7059), 737–740. https://doi.org/10.1038/nature04047
  - **What it reports:** One trained female per group seeded a different tool technique. Most of her group adopted it, no animal in a third group without an expert mastered the task, and some that found the alternative still went back to the group's method. This is the group-seeding version of the two-action design, not a linear chain.
  - Checked: PubMed record.
