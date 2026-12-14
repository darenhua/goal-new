# Quantitative model

[Start here](../README.md) · [Paper](source/Realizing-Intent.md) · [Observed results](EVALUATION.md)

The workspace separates two questions. **Which earlier results still establish a claim?** The reducer answers from recorded dependencies and judgments. **Which outcomes could a strategy recover under specified limits?** The calculators answer under explicit modeling assumptions. The live experiments separately measure actual submissions.

## Reading progress

An accepted improvement changes a Problem's output head. Reverification of the same content renews support. Returning it to a parent or reusing it later leaves the original iteration count unchanged. The UI counts decisions and shared versions. It makes no numerical quality claim from those counts.

The paper's progress bound requires a fixed quality scale and certified positive lower gains. Under that condition `progress(initial, gains)` computes the lower bound $q_0 + \sum_i g_i$. A new criterion can change the standard. An older acceptance remains inspectable even when it no longer supports the new claim.

## What the agent could guarantee

**Eval lab → Policy choice** implements the finite feasibility theorem. A row is a policy with maximum work and reviews across all paths. A column is a possible private goal. Each entry is the supplied conditional probability of success, including the requirement to avoid invalid commitments. Discard a policy if either cap can be exceeded. Choose weights before learning the goal.

$$
v = \max_{\lambda \ge 0,\ \sum_i\lambda_i=1}
     \min_j \sum_i \lambda_i L_{ij}.
$$

[feasibility.mjs](../lib/feasibility.mjs) enumerates vertices for up to five policies and five environments. For a support of size $k$, the normalization and $k$ independent tight environment constraints determine the mixture and value. Exact rational Gaussian elimination skips singular systems. Each candidate is checked against every column. Solving the transposed complementary game supplies a matching upper certificate. Probabilities in the certificate are exact fractions. Percentages in the UI are rounded.

The example asks whether a rename should preserve or reset a count. With one review and two units of work, two opposite deterministic choices can each fail completely. A fair lottery guarantees 1/2 against either user. At three units and two reviews, a hypothetical informative demonstration achieves certainty under the entered rates. Editing the menu changes the answer. With indistinguishable states and $m$ disjoint correct choices, the identity matrix yields exactly $1/m$.

Work demand is found at the least menu cost that achieves the target under the review cap. The finite menu is an assumption. The result makes no optimality claim over unlisted agent strategies.

## Repairing an ordered review

**Eval lab → Recovery region** enumerates every error set. Predictions refer to independent, fixed binary choices with accuracy at least one half. Construction realizes the chosen behavior exactly. A rejection discloses all errors in the first failing group. A final confirmation consumes one review. Only the disclosed errors are changed.

For choice set $S$, let $w(S)$ sum the prices of the union of invalidated nodes and their downstream dependents. A shared node is charged once per repair. Let $c_0$ be the fresh build, $c_p$ the prediction purchase and $G$ the ordered review groups. For initial error set $E$,

$$
C(E) = c_0 + c_p + \sum_{g\in G}w(E\cap g),\qquad
L(E) = 1+\sum_{g\in G}\mathbf{1}[E\cap g\ne\varnothing].
$$

The calculation sums the probability mass of sets fitting both caps. It enumerates rather than samples. Costs and probabilities here use JavaScript numbers. The implementation treats certainty separately when demand is requested, so a small positive tail still matters. The general function allows up to 16 choices. The per-project editor limits its displayed table to eight.

![Recovery region](images/recovery.png)

The following cases use the paper’s five-unit graph with fair predictions, nine units and two reviews.

| Review structure | Recoverable error sets | Reliability |
| --- | --- | ---: |
| A then B then C | ∅, A, B, C | 4/8 |
| A and B together, then C | ∅, A, B, C, AB | 5/8 |
| All at once | All except ABC | 7/8 |

In the middle case the pivotal probabilities are 1/4, 1/4 and 3/4. Improving C by a quarter is most valuable at the same repair budget. A one-unit prediction purchase competes with repair work. At ten units, buying the increase for A yields 11/16 and buying it for C yields 13/16. The least cost for 80% across that menu is ten. The interactive **Work needed** number uses the current accuracy settings. The separate purchase panel compares spending another unit with keeping the full repair budget.

### Apply it to the work in front of you

Choose **Spatial → Model repair costs**. [scenario.mjs](../lib/scenario.mjs) translates the currently applicable accepted output into a graph of exact dependencies, including sibling requirements. The alternative plan graph follows required parts of the selected reduction and assumes they will all be used. Optional questions and undeclared dependencies are outside the plan forecast.

Choose the uncertain criteria, group order, per-output costs, assumed accuracies, total work, reviews and reliability target. Compare the estimated effect of changing one requirement with the actual validity path before saving a revision. **Save calculation** captures the chosen refs and inputs with every error-set row. A user's real requirement may have many interpretations or be correlated with another one. This calculator models a binary approximation.

## Other claims checked

| Paper result | Implemented calculation |
| --- | --- |
| Allocation and architecture dominance | `allocate` ranks declared prediction purchases. `dominates` compares work and review counts for every identical error set, returning a witness against proposed dominance. |
| Fixed threshold | `threshold` uses the balanced product $(q+1)^{r-s}(q+2)^s$ for $b=qr+s$ probes, capped at the number of levels. Three batches of three can distinguish all 64 levels. |
| Changing question | `guaranteed` recursively minimizes immediate completion versus each demo cost plus the most expensive continuation. The example's mock-up costs at most eight units, while the working prototype guarantees seven. |
| Disjoint composition | `productLaw` combines work and failed-review distributions for independent projects with disjoint choice and rebuild node IDs, concatenated groups and one final confirmation. A shared rebuild requires the joint model. |
| Stability | `stabilityBound` clips the sum of supplied stagewise total variation bounds at one. These bounds must apply at every shared history, including initialization and the success flag. |
| Review content | `reviewContent` compares pass/fail, first wrong bit and full disclosure under fair guesses and unlimited work. |

See [math.mjs](../lib/math.mjs), [the independent recurrence tests](../test/math.test.mjs) and [the finite-game tests](../test/feasibility.test.mjs). The test suite checks 7,425 ordered-review comparisons against an exhaustive adaptive search, 3,960 threshold cases against a recurrence, and both certificates on all 512 binary three-by-three matrices. It also checks 24 isolated HTTP controls across the eight error sets and three protocols. These finite checks support the implementation. They are not a proof about the behavior of language models.
