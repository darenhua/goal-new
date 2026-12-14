# Intent Realization

*Spatial and Temporal Recursion Under Incomplete Intent*

## Abstract

Trying a version can reveal what to build next. Spatial recursion assembles the parts. Temporal recursion revises the problem. For fixed choices under ordered review, we prove that optimal reliability equals the probability that the initial errors fit the repair and review budgets.

## 1. The problem of one iteration

A designer asks for a counter. After trying it, she asks for two. She labels them Tea and Coffee, records four orders and swaps the rows.

| Before the swap | Counts follow positions | Counts follow drinks |
| --- | --- | --- |
| Tea 3 | Coffee 3 | Coffee 1 |
| Coffee 1 | Tea 1 | Tea 3 |

She chooses the last column. With one counter, no swap could have revealed the difference.

### Definition 1 — Episode

In one episode, a problem $P$ asks an agent to improve a version $x\in\mathcal X$ within $b$ units of work and $r$ reviews. The history $h$ records actions, versions and observations.

### Definition 2 — Intent and specification

Let $\mathcal C$ be the set of admissible versions. Write $(x,y)\in R$ if $y$ meaningfully improves on $x$.

$$
 S(x)=\{y\in\mathcal C:(x,y)\in R\}.
$$

The specification $\phi$ approximates the target $S(x)$. Either can change with experience.

### Definition 3 — Accepted iteration

An accepted iteration replaces $x$ by $y$ with approval, the required checks and $y\in S(x)$. For a quality score $Q$ and minimum gain $\varepsilon>0$, membership means

$$
 \boxed{y\in\mathcal C\quad\land\quad Q(y)-Q(x)\ge\varepsilon.}
$$

Acceptance is *sound* if approval after checks implies $y\in S(x)$.

### Corollary 1 — Progress under a fixed standard

For a fixed $Q$, successive accepted versions satisfy

$$
 Q(x_n)\ge Q(x_0)+\sum_{i=1}^{n}\varepsilon_i .
$$

**Proof.** Add the gains. All intermediate scores cancel. $\square$

If $Q\le Q_{\max}$ and $\varepsilon_i\ge\varepsilon>0$, then $n\le\lfloor(Q_{\max}-Q(x_0))/\varepsilon\rfloor$. Attempts can outnumber gains.

---

## 2. Spatial and temporal recursion

### Definition 4 — Materialization

An idea $q$ proposes how to meet an obligation. Agent $A$ attempts to realize it.

$$
  \operatorname{Materialize}_A(q,h,b)
   \longrightarrow (\underbrace{y}_{\text{candidate or failure}},\,
                     \underbrace{e}_{\text{evidence}},\,
                     \underbrace{u}_{\text{work spent}}),\qquad u\le b .
$$

A scientific attempt states a prediction and tests it against the candidate. One judgment evaluates the result. A second decides which experiment is worth doing next.

### Spatial recursion — What must work together?

### Definition 5 — Three uses of a result

| Relation | Operation | Example |
| --- | --- | --- |
| OR | Select an alternative | Store by position or by drink. |
| AND | Integrate required parts | Store, route clicks and render by one key. |
| EVIDENCE | Update a belief | Swap rows and ask which count should move. |

Apply the same solver to each child. Many child iterations can establish one parent improvement.

### Definition 6 — Sound decomposition

Let $S_i$ be the acceptable answers to child $i$, $\Gamma$ the compatible tuples, and $I$ a partial integration map. A decomposition of the parent target $S$ is sound if

$$
 \boxed{\Gamma\cap\prod_i S_i\ \subseteq\,
 \{\mathbf u\in\operatorname{dom}I:I(\mathbf u)\in S\}.}
$$

**Counterexample.** Both bits of $(0,1)$ are valid. A parent requiring agreement still fails.

**Proposition 1.** In a finite directed acyclic graph, valid leaves and compatible applications of sound rules yield a valid root.

**Proof.** Apply Definition 6 in dependency order. $\square$

### Temporal recursion — What should change after trying it?

### Definition 7 — Revision

A verdict $a$ decides which version to keep. Feedback $f$ can change the specification $\phi$ and the problem graph $G$. Run the same solver again at that node on the revised problem.

$$
 (x',\phi',G')=\operatorname{Revise}(x,\phi,G,q,y,e,a,f).
$$

| Attempt | What the test showed |
| --- | --- |
| Position | Swapping the rows moved the count to another drink. |
| Name | Renaming a drink lost the count. |
| Stable ID | The count stayed with the drink through both changes. |

**Figure 1.** Three attempts at choosing a key produce one root improvement. The increment rule survives all three. A rejected attempt can leave $x$ unchanged while revising $\phi$ or $G$.

---

## 3. How much intelligence does a problem require?

If an agent can build either counter, can more thought tell it which one the designer wants?

### Definition 8 — Incomplete intent

Let $W(h)$ contain all private states consistent with $h$. A decision is ambiguous when

$$
 \boxed{\bigcap_{w\in W(h)} S_w(x)=\varnothing.}
$$

No answer works in every case. An attempt *enables* a distinction if it first makes a decisive test available. Two unequal counts enable the swap test. A direct question might settle it sooner.

### Proposition 2 — The limit of inference

If $m$ situations have disjoint targets and identical observation laws at every step, any agent making one final choice has worst-case success at most $1/m$.

**Proof.** Equal histories give the same distribution of next actions and replies. Induction gives a common output law $\nu$. Disjointness gives $\sum_i\nu(S_i)\le1$. At least one term is at most $1/m$. $\square$

A demo may reveal a preference or help form it. Choosing by a fair coin initially or at the first relevant demo gives identical reply laws if the choice is then kept.

### Definition 9 — Intelligent work

Fix the model, tools, prior knowledge, programs and prices of $A$. A credit buys a unit of its service. Charge all work, including failures and verification. Count reviews separately.

**Example.** An LLM agent plans, edits two modules and integrates for $2+2(3)+1=9$ credits.

### Definition 10 — Realization intelligence

Policies in $\Pi_A(b,r)$ act on available information and respect both caps on every run. Success requires a valid root improvement by the deadline and no invalid root commitment.

Intelligence is the profile of reliability $A$ can attain across problems and budgets.

$$
 \boxed{\mathcal{I}_A(P;b,r)=\max_{\pi\in\Pi_A(b,r)}\ \min_{\omega\in\Omega}
       \Pr_{\omega,\pi}(\text{success}).}
$$

Choose $\pi$ before learning the private instance $\omega\in\Omega$. A deployed policy may fall short.

### Definition 11 — Intelligence demand

For required reliability $\rho\in(0,1]$, the least sufficient work is

$$
 \mathsf{D}_A(P;\rho,r)=\min\{b:\mathcal{I}_A(P;b,r)\ge\rho\}, \qquad \min\varnothing=+\infty .
$$

If $\mathsf{D}_A>b$, the problem exceeds the budget. If $\mathsf{D}_A=\infty$, more work alone cannot help.

### Theorem 1 — Feasibility

For pure policy success rates $L_{\pi\omega}$, a finite system attains $\rho$ iff some weights satisfy

$$
 \lambda_\pi\ge0,\quad \sum_\pi\lambda_\pi=1,\quad
 \sum_\pi\lambda_\pi L_{\pi\omega}\ge\rho\quad\text{for every }\omega.
$$

**Proof.** The weights specify the initial lottery over policies. Apply total probability. $\square$

---

## 4. The cost of revision

Fix $n$ binary design choices. The reviewer has a hidden target $z\in\{0,1\}^n$. The agent must build a match and obtain confirmation. It can change any choices between submissions.

### Definition 12 — Dependency cost

In a directed acyclic graph, node $v$ costs $c_v\ge0$ credits. Changing choice $i$ invalidates nodes $D_i$. The first build costs $g_0$. Changing a set $T$ costs $w(T)$.

$$
 g_0=\sum_v c_v,\qquad
 w(T)=\sum_{v\in\bigcup_{i\in T}D_i}c_v .
$$

A shared part is rebuilt once per change set. Only the current version is cached.

### Definition 13 — Ordered review

Partition the choices into ordered groups $B_1,\ldots,B_m$. A review confirms a match or reports *all* errors in the *first* failing group. Later groups reveal nothing. Every submission uses one review.

### Definition 14 — Predictive skill

Before building, the agent receives a proposal $Y$. For every fixed $z$, its predictions are independently correct with probabilities

$$
 \Pr(Y_i=z_i\mid z)=p_i,\qquad \tfrac12\le p_i\le1.
$$

The proposal and reviews are the only clues. Construction is exact. Bookkeeping is free.

### Definition 15 — Recovery cost

Start with the proposal. Correct only the reported errors after each failed review. For initial error set $S$ and initial cost $c_0$ including the proposal and first build, this uses

$$
 \underbrace{C(S)=c_0+\sum_j w(S\cap B_j)}_{\text{work across parts}}
 \qquad
 \underbrace{L(S)=1+\sum_j\mathbf{1}\{S\cap B_j\ne\varnothing\}}_{\text{reviews across versions}}.
$$

The **recovery region** contains all error sets this policy can afford.

$$
 \mathcal{F}_{b,r}=\{S:C(S)\le b,\ L(S)\le r\}.
$$

### Theorem 2 — Exact reliability under ordered review

Let $E=\{i:Y_i\ne z_i\}$. Under Definitions 12–15, even an agent allowed to anticipate later corrections and randomize cannot improve on the policy above.

$$
 \boxed{\displaystyle\mathcal{I}_A(P;b,r)=\Pr(E\in\mathcal{F}_{b,r})=
 \sum_{S\in\mathcal{F}_{b,r}}\prod_{i\in S}(1-p_i)\prod_{i\notin S}p_i .}
$$

**Proof idea.** Each group that fails on first inspection forces a separate repair. Under a uniform target, guessing against the proposal cannot lower the error rate on an unseen choice. Appendix A proves the bound.

Assign infinite cost if $L(S)>r$. Demand is the $\rho$-quantile of the resulting work cost.

**Consequence.** With fair guesses and unlimited work, a bare rejection requires up to $2^n$ submissions for certainty. Naming the first wrong bit reduces this to $n+1$.

---

## 5. Where should the agent spend one more credit?

Consider five parts costing one credit each. The agent guesses three choices $A,B,C$ fairly and independently. It has four repair credits and two reviews.

Identity $A$ and storage $B$ feed a shared lookup. The lookup and display $C$ feed the screen.

| Review groups | Recoverable sets | Success |
| --- | ---: | ---: |
| $A\mid B\mid C$ | 4 of 8 | 50% |
| $AB\mid C$ | 5 of 8 | 62.5% |
| $ABC$ | 7 of 8 | 87.5% |

**Figure 2.** Bars separate review groups. Only the grouping changes.

### Example — Why five of eight?

For $AB\mid C$, fixing $A$ and $B$ together costs four. Fixing $C$ costs two but needs its own round. With only one chance to revise, the affordable sets are

$$
 \mathcal{F}_{9,2}=\{\varnothing,\{A\},\{B\},\{C\},\{A,B\}\}.
$$

Each set has probability $1/8$. Hence success is $5/8$.

### Theorem 3 — Allocating a shared budget

Before seeing the proposal, choose from a finite menu including a free plan. Plan $k$ costs $a(k)$ and yields accuracies $p(k)$. Write $V_p$ for Theorem 2 with $c_0=g_0$. Then

$$
 \mathcal{I}_A(P;b,r)=\max_{k:\,a(k)\le b}V_{p(k)}(b-a(k),r).
$$

**Proof.** Choose a maximizing plan. The same uniform target bounds every plan's average success by its displayed value. A lottery cannot exceed their maximum. $\square$

### Which prediction should improve?

At fixed repair budgets, improving $p_i$ by $\eta$ raises success by exactly

$$
 \eta\,\Pr\{T\in\mathcal{F}_{b,r},\ T\cup\{i\}\notin\mathcal{F}_{b,r}\}.
$$

Condition on the other errors $T$. Only cases where $i$ decides recovery matter [11].

Spend a tenth credit to raise one accuracy from $1/2$ to $3/4$. Under $AB\mid C$ we obtain

$$
 \begin{aligned}
 \text{Improve } A &: \quad 5/8+(1/4)(1/4)=11/16,\\
 \text{Improve } C &: \quad 5/8+(1/4)(3/4)=13/16.
 \end{aligned}
$$

$A$ matters only when $C$ is wrong and $B$ is right. $C$ matters whenever $A$ or $B$ is wrong. The cheapest repair deserves the extra reasoning.

### Theorem 4 — Comparing architectures

For the same choices, $U$ is at least as reliable as $V$ at every budget and every common prediction profile if and only if, for every error set $S$,

$$
 C_U(S)\le C_V(S)\quad\text{and}\quad L_U(S)\le L_V(S).
$$

**Proof.** Inclusion of recovery regions suffices. If an inequality fails, use $V$'s costs at $S$ as caps. Predict perfectly outside $S$ and fairly inside. $V$ always succeeds. $U$ fails with probability at least $2^{-|S|}$. $\square$

---

## 6. When a version changes the question

A review can reveal an answer or introduce an entirely new obligation.

### A fixed question

A designer has a highest acceptable level of automation $z\in\{1,\ldots,N\}$. A demonstration at level $j$ reveals whether $j\le z$. The agent must identify $z$.

### Theorem 5 — Depth versus breadth

Allow $b$ demonstrations in $r\ge1$ batches. Each batch can use the preceding replies. Write $b=qr+s$, where $0\le s<r$. Optimal randomized worst-case success is

$$
 \boxed{\min\left\{1,\frac{(q+1)^{r-s}(q+2)^s}{N}\right\}.}
$$

**Proof idea.** A batch of $k$ thresholds cuts an interval into at most $k+1$ pieces. Across batches these counts multiply. Balanced batch sizes maximize the product. Appendix B gives the construction.

| For 64 possible levels | One batch | Three batches | Six batches |
| --- | --- | --- | --- |
| Demonstrations for certainty | 63 | 9 | 6 |
| Number distinguished | 64 | $4^3$ | $2^6$ |

Grouping corrections saves rebuilds. Separating experiments lets one answer guide the next.

### A changing question

After dragging a row, the designer asks for undo. The graph gains an edit history. Reuse the proof that reordering preserves counts only if its assumptions still hold.

Let $M(h)$ be the least work guaranteeing completion without another demo, including validation ($+\infty$ if impossible). A demo $d$ costs $c_h(d)$ and yields a reply $f\in F_h(d)$. History $hdf$ includes the revised graph and the work we can reuse.

For known finite moves and replies, the least guaranteed cost with $j$ exploratory reviews satisfies

$$
 \begin{aligned}
 J_0(h)&=M(h),\\
 J_{j+1}(h)&=\min\left\{M(h),\ \min_d\left[c_h(d)+\max_{f\in F_h(d)}J_j(hdf)\right]\right\}.
 \end{aligned}
$$

**Proof.** Finish now or pay for a demo and its costliest possible continuation. Choosing a minimizing action at each history attains the bound by induction. $\square$

| Demonstration | Build | Work left after either reply | Worst case |
| --- | --- | --- | --- |
| Mock-up | 1 | 2 or 7 | 8 |
| Working prototype | 3 | 1 or 4 | 7 |

Both reveal the same preference. Only the working version guarantees completion for seven credits. If a reviewer can always add $b+1$ unit-cost obligations, no budget $b$ suffices.

### Conclusion

Choose a version for what it lets the reviewer decide and how much work survives that decision.

---

## Appendix A. Why correcting only reported errors is optimal

### Finite model

A problem $P$ fixes finite artifact, action and observation sets, an initial public record, a horizon and a nonempty finite set of environments $\Omega$. Each $\omega$ has a private state $s$, an initial law and a transition rule

$$
 K_\omega(s',o\mid s,h,a).
$$

The agent chooses a legal action $a$ from its history and memory. It sees the observation $o$, never the private state directly. A public rule appends the action and observation to $h$. The review standard may depend on $(\omega,s,h)$.

Fix the success event, tools, prices and finite set of pure controllers in advance. Permit random mixtures and stopping. Prices and budgets are nonnegative integers. Theorem 1 gives a linear program. Finding an optimal controller online can itself cost work.

For Theorem 2 the horizon accommodates all $r$ reviews. The controller can submit any full assignment it can afford. Each transition costs $w(T)$ for exactly the changed choices $T$. Only submitted versions receive feedback.

### Proof of Theorem 2

**1. Attain the bound.** Submit $Y$. After a failure, flip precisely the reported bits. Each affected group fails once. One final review confirms success. The costs are $C(E)$ and $L(E)$. The error law is the same for every target.

**2. Expose each group once.** For the upper bound, choose a uniform target $Z$. Worst-case success cannot exceed average success. Given $Y=y$, the target bits are independent and

$$
 \Pr(Z_i=y_i\mid Y=y)=p_i .
$$

Fix $y$ and the policy's private random seed. Let $M_j$ be the errors in group $B_j$ when the reviewer first reaches it, including silently passed groups. For any group never reached, use $y$ as the guess in this proof. A group's first guess can depend only on $y$, the seed and earlier groups.

**3. Charge each repair once.** Each nonempty $M_j$ forces a rejection. On a successful run every bit in $M_j$ must change before that group passes. Those transitions cost at least $w(M_j)$ because their changed sets cover $M_j$. These intervals share no transition, even when they touch the same part. Therefore

$$
 \text{success}\ \Longrightarrow\ M=\bigcup_j M_j\in\mathcal{F}_{b,r}.
$$

**4. Compare first guesses.** Expose the bits in group order. Conditional on earlier bits, the error probability $q_i$ is either $1-p_i$ or $p_i$. Thus $q_i\ge1-p_i$. With independent $U_i$ uniform on $[0,1]$, generate the two error sets together.

$$
 i\in M\ \Longleftrightarrow\ U_i\le q_i,\qquad
 i\in E\ \Longleftrightarrow\ U_i\le 1-p_i .
$$

These sets have the required laws and $E\subseteq M$. The recovery region is closed under subsets because removing errors cannot increase work or reviews. Hence

$$
 \Pr(\text{success})\le\Pr(M\in\mathcal{F}_{b,r})\le\Pr(E\in\mathcal{F}_{b,r}).
$$

Averaging over proposals and seeds proves the upper bound. Step 1 attains it. $\square$

---

## Appendix B. Composition and limits

### When do local checks suffice?

For nonempty $W$, checks on each input alone accept exactly the valid pairs iff

$$
 W=\pi_1(W)\times\pi_2(W).
$$

**Proof.** Independent tests accept a product, which equals the product of its coordinate projections $\pi_i(W)$. Conversely, use these projections as tests. Bit agreement fails this criterion. $\square$

A design is a directed hyperedge $(p_1,\ldots,p_k)\to p$. A sound rule can be vacuous. To use it, the agent must find a compatible tuple. One output can serve as both evidence and a required part.

**Substitution.** Identify $u,v$ if $O(K[u])=O(K[v])$ in every well-typed surrounding construction $K$, with failure observable. Allow fixed siblings. Replacing inputs one at a time preserves observations, so integration is well defined on equivalence classes [13]. Adding a new test can split a class. Position and identity agree until a swap distinguishes them.

### Proposition 3 — Product law

Define the polynomial $F(s,t)=\mathbb{E}[s^{C(E)-c_0}t^{L(E)-1}]$. For projects with disjoint choices and rebuild nodes, independent errors, concatenated groups and a shared final confirmation,

$$
 c_0=c_{0,1}+c_{0,2},\qquad F=F_1F_2.
$$

**Proof.** Repair work and failed reviews add. Independence factors the expectation. Sum coefficients up to exponents $(b-c_0,r-1)$ to obtain reliability. Merged groups need a new joint cost. $\square$

### Proof of Theorem 5

A batch of $k$ sorted probes has at most $k+1$ reply patterns. After any reply the remaining budget is $b-k$. Induction therefore bounds the number of terminal transcripts by

$$
 H=\max_{\sum_j k_j\le b}\prod_{j=1}^{r}(k_j+1)=(q+1)^{r-s}(q+2)^s.
$$

Moving one probe from a larger batch to a smaller one increases the product whenever their sizes differ by at least two. Each transcript names one level. Under a uniform target, any fixed seed succeeds on at most $H$ levels. Averaging bounds randomized worst-case success by $H/N$.

For attainment choose $\min(N,H)$ levels uniformly without replacement. In a balanced schedule, divide the selected levels into at most $k+1$ consecutive groups, each no larger than the remaining capacity. Probe the first level of each group after the first. Recurse in the identified group. Every selected target is found, giving the claimed probability. $\square$

### Proposition 4 — Stability

Fix policies, prices and environment labels. Suppose observation laws differ by at most $\epsilon_t$ in total variation at every shared history and action, including initialization and the final success flag.

$$
 |\mathcal{I}_A-\mathcal{I}'_A|\le\min\{1,\textstyle\sum_{t=0}^H\epsilon_t\}.
$$

**Proof.** Couple common mass at each step. A union bound limits divergence uniformly over policies and environments. Taking extrema preserves the bound. $\square$

---

## Appendix C. Consequences and checks

**Review content.** For fair guesses, $r\ge1$ and unlimited work, optimal reliability is

$$
 \underbrace{\min(1,r/2^n)}_{\text{pass or fail}}
 \qquad\text{or}\qquad
 \underbrace{2^{-n}\sum_{k=0}^{\min(n,r-1)}\binom nk}_{\text{first erroneous bit reported}}.
$$

With only rejection, a fixed seed tries at most $r$ strings before success or exhaustion. A random ordering attains the uniform bound. Singleton groups give the second formula by Theorem 2.

**Architecture.** With enough singleton reviews, fair guesses and $n$ unit-cost parts, certainty requires $2n$ work for independent parts but $n+n(n+1)/2$ in a chain. Each repair rebuilds its descendants. With one group and two reviews both require $2n$.

$L_U\le L_V$ pointwise iff $U$ merges whole groups of $V$, ignoring order. Splitting a group separates a witnessing pair. Theorem 2 uses only monotonicity, subadditivity and $w(\varnothing)=0$. Thus merging groups cannot increase work. Splitting a node into parts always rebuilt together at unchanged total cost preserves reliability.

**Simulation.** If $A'$ simulates every policy of $A$ preserving observations, effects and reviews for work at most $\alpha b+\beta$, then $\mathsf{D}_{A'}\le\lceil\alpha\mathsf{D}_A+\beta\rceil$ for finite demand and $\alpha,\beta\ge0$. Equal-cost simulation both ways preserves the profile.

**Numerical check.** With $AB\mid C$, nine credits allow one error after paid inference, giving $5/8$, the same as fair guesses without that purchase. Ten credits achieve $13/16$. Thus $\mathsf{D}_A(P;0.8,2)=10$.

The verifier \texttt{verify\_realization.py} compared Theorem 2 with exhaustive search. All 3,524 comparisons on one to three choices and 780 recurrence checks of Theorem 5 agreed. For LLMs, measure root acceptance, false passes, work and reviews on matched tasks. Correlated errors or extra feedback can invalidate Theorem 2.

**Related work.** We draw on bounded intelligence [1–3], planning [4, 5], AND/OR search [6], design [7], incremental builds [8], string identification [9, 10] and search in rounds [12].

### References

1. [S. Legg and M. Hutter (2007). *Universal Intelligence: A Definition of Machine Intelligence*.](https://arxiv.org/abs/0712.3329)
2. [S. Russell and D. Subramanian (1995). *Provably Bounded-Optimal Agents*. JAIR 2, 575–609.](https://arxiv.org/abs/cs/9505103)
3. [F. Chollet (2019). *On the Measure of Intelligence*. arXiv:1911.01547.](https://arxiv.org/abs/1911.01547)
4. [L. P. Kaelbling, M. L. Littman and A. R. Cassandra (1998). *Planning and acting in partially observable stochastic domains*. Artificial Intelligence 101, 99–134.](https://people.csail.mit.edu/lpk/papers/aij98-pomdp.pdf)
5. [S. Russell and E. Wefald (1991). *Principles of metareasoning*. Artificial Intelligence 49, 361–395.](https://doi.org/10.1016/0004-3702(91)90015-C)
6. [C. L. Chang and J. R. Slagle (1971). *An admissible and optimal algorithm for searching AND/OR graphs*. Artificial Intelligence 2, 117–128.](https://doi.org/10.1016/0004-3702(71)90006-3)
7. [K. Dorst and N. Cross (2001). *Creativity in the design process: co-evolution of problem–solution*. Design Studies 22, 425–437.](https://doi.org/10.1016/S0142-694X(01)00009-6)
8. [A. Mokhov, N. Mitchell and S. Peyton Jones (2018). *Build Systems à la Carte*. ICFP.](https://www.microsoft.com/en-us/research/publication/build-systems-la-carte/)
9. [P. Afshani et al. (2019). *The query complexity of a permutation-based variant of Mastermind*. Discrete Applied Mathematics 260, 28–50.](https://arxiv.org/abs/1812.08480)
10. [H.-J. Böckenhauer et al. (2012, revised 2013). *The String Guessing Problem as a Method to Prove Lower Bounds on the Advice Complexity*. ECCC TR12-162.](https://eccc.weizmann.ac.il/report/2012/162/)
11. [S. Eryilmaz and A. R. Bozbulut (2014). *Computing marginal and joint Birnbaum, and Barlow–Proschan importances in weighted-k-out-of-n:G systems*. Computers & Industrial Engineering 72, 255–260.](https://doi.org/10.1016/j.cie.2014.03.025)
12. [S. Brânzei, D. Paparas and N. Recker (2020). *Searching, Sorting, and Cake Cutting in Rounds*. arXiv:2012.00738.](https://arxiv.org/abs/2012.00738)
13. [H. Comon et al. *Tree Automata Techniques and Applications*, §1.5.](https://www.eecs.harvard.edu/shieber/Projects/Transducers/Papers/comon-tata.pdf)
