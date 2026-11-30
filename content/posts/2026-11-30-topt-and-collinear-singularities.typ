#import "/lib/post.typ": post
#import "/lib/figures.typ": diagram-frame
#import "/data/posts/2026-11-30-topt-and-collinear-singularities/dis.typ": dis-setup
#import "/data/posts/2026-11-30-topt-and-collinear-singularities/figures.typ": cut-orderings, regular-vertices, rep, rep-bar, rep-block
#import "/data/posts/2026-11-30-topt-and-collinear-singularities/pinch.typ": k0-pinch, kt-pinch

#show: post.with(
  title: [Reading collinear singularities in time-ordered perturbation theory],
  summary: "Follow one gluon through a deep-inelastic scattering diagram. Moving the final-state cut reveals an outgoing pole that cancels and an incoming pole that survives.",
  tags: ("qft", "qcd"),
)

An incoming quark emits a gluon, absorbs a photon, and reabsorbs the gluon.
When the gluon travels parallel to the outgoing quark, two cuts of this
diagram give opposite collinear poles. Turn the gluon toward the incoming
quark and a pole survives. We can see the difference by drawing a vertical
line through the diagram and asking which particles it crosses.

= How to read a time slice

In time-ordered perturbation theory (TOPT), each term puts the vertices in
a definite chronological order. Between successive vertices, each internal
line carries its positive on-shell energy. The denominator for that interval
is the energy supplied to the intermediate state minus the sum of its
particle energies. An intermediate state can propagate for a long time when
this difference approaches zero. For a massless splitting, the gap can close
when the daughter momenta become parallel while both energies stay nonzero.

Take a massless incoming quark of momentum $P$ and a spacelike photon of
momentum $q$ in deep-inelastic scattering (DIS). This is one interference
graph at first order in $alpha_s$. We will follow its energy factors. The
loop-energy integral has already been done. The remaining integration is over
the three components of $bold(k)$, the spatial momentum carried by the gluon.

#figure(
  diagram-frame(dis-setup()),
  alt: "The quark runs through A, B, C and D. A gluon connects A to C, and the photon couples at B and D. The real final cut crosses lines 2 and 4. The virtual final cut crosses line 3.",
  caption: [Read time from left to right. Arrows on quark lines follow fermion
    flow. The guides $f'$ and $f$ are alternative positions for the final cut.],
)

Start with the ordering $A B C D$. Line 4 is the gluon. The quark legs on
either side of the photon vertex $B$ are 1 and 2, and the quark after $C$ is
line 3. Their energies are

$ E_1 &= abs(bold(P) - bold(k)), & E_2 &= abs(bold(P) + bold(q) - bold(k)), \
  E_3 &= abs(bold(P) + bold(q)), & E_4 &= abs(bold(k)). $

#rep-bar()

A physical cut specifies which particles make up the final state. The factor
on that slice becomes $2 pi$ times a delta function of its energy gap.
Denominators to the left keep $+i 0$. Those to the right belong to the
conjugate amplitude and carry $-i 0$.

= Move the cut across one vertex

Keep $A B C D$ fixed. Cut between $B$ and $C$ first. This is the *real cut*
$f'$. #rep([Quark 2 and gluon 4 cross it, so $P^0 + q^0 = E_2 + E_4$. Look one
slice to its right, after $C$. Only quark 3 is there.], [Quark $P + q - k$ and
gluon $k$ cross it, so $P^0 + q^0 = abs(bold(P) + bold(q) - bold(k)) +
abs(bold(k))$. Look one slice to its right, after $C$. Only quark $P + q$ is
there.]) Its factor becomes

#rep-block(
  $ 1 / (P^0 + q^0 - E_3 - i 0) = +1 / (E_2 + E_4 - E_3 - i 0). $,
  $ 1 / (P^0 + q^0 - abs(bold(P) + bold(q)) - i 0) = +1 / (abs(bold(P) + bold(q) - bold(k)) + abs(bold(k)) - abs(bold(P) + bold(q)) - i 0). $,
)

Now slide the cut past $C$. This is the *virtual cut* $f$. #rep([Only quark 3
crosses it, so $P^0 + q^0 = E_3$.], [Only quark $P + q$ crosses it, so
$P^0 + q^0 = abs(bold(P) + bold(q))$.]) The two-particle slice is now to the
left of the cut. Its factor becomes

#rep-block(
  $ 1 / (P^0 + q^0 - E_2 - E_4 + i 0) = -1 / (E_2 + E_4 - E_3 - i 0). $,
  $ 1 / (P^0 + q^0 - abs(bold(P) + bold(q) - bold(k)) - abs(bold(k)) + i 0) = -1 / (abs(bold(P) + bold(q) - bold(k)) + abs(bold(k)) - abs(bold(P) + bold(q)) - i 0). $,
)

The minus sign comes from exchanging the energies on the two sides of the
subtraction. #rep([The spatial momenta of 2 and 4 add to that of 3. When 2 and
4 point in the same direction, their energies add as well.], [The spatial
momenta $bold(P) + bold(q) - bold(k)$ and $bold(k)$ add to $bold(P) +
bold(q)$. When they point in the same direction, their energies add as well.])
Both cuts then
select the same total energy. For an inclusive measurement the two states
have equal weight in this limit, and their leading outgoing collinear poles
cancel in the cut sum. Away from the limit the cuts sample different energies
and can leave a finite contribution.

The graphic gives the whole sum for this graph. For $f'$, the two vertices on
each side can exchange places independently, giving $2! times 2! = 4$ terms.
For $f$, any permutation of $A,B,C$ can precede $D$, giving $3! = 6$.
The same outgoing cancellation occurs in the ordering $B A C D$.

#cut-orderings()

At fixed external $q$, the cut delta remains in the integrand. The virtual
cut depends only on $P$ and $q$, so integrating over $bold(k)$ leaves its
delta in place. The energy-integrated view integrates the cut with
$(dif q^0)/(2 pi)$ at fixed spatial momenta. The
delta then disappears with unit Jacobian. Each remaining factor, and any
measurement weight, is evaluated at the value of $q^0$ selected by that cut.

= Turn the gluon toward the incoming quark

Go back to the first slice, immediately after $A$. The quark and gluon
there have total spatial momentum $bold(P)$, and their energy factor is

#rep-block(
  $ 1 / (P^0 - E_1 - E_4 + i 0). $,
  $ 1 / (P^0 - abs(bold(P) - bold(k)) - abs(bold(k)) + i 0). $,
)

If they point in the direction of $bold(P)$ and both have nonzero energy,
then #rep($E_1 + E_4 = P^0$, $abs(bold(P) - bold(k)) + abs(bold(k)) = P^0$). This is the incoming collinear configuration. At fixed
longitudinal sharing, the energy gap vanishes quadratically in transverse
momentum. In four dimensions the transverse measure times a single such pole
scales as $(dif abs(bold(k)_perp)) / abs(bold(k)_perp)$ when the coefficient
is nonzero. That is a logarithmic divergence. Sending the gluon energy to
zero reaches a separate soft endpoint.

Four terms start with $A$ and contain this slice. They are #box[AB | CD]
and #box[AB | DC] on the real cut, and #box[ABC | D] and #box[ACB | D]
on the virtual cut. The first slice sits to the left of *both* final cuts.
Moving the cut across $C$ leaves its sign in place. To see why the incoming pole survives, inspect
where the two cuts have support. Write the partonic Bjorken variable as
$hat(x) = -q^2/(2 P dot q)$. The virtual cut puts the single massless quark
$P+q$ on shell, which requires $hat(x)=1$. On the real cut the gluon can
carry away a finite fraction of the incoming momentum. If quark 1 carries
the fraction $z$, quark 2 is on shell when

$ (z P + q)^2 = 2 z P dot q + q^2 = 0 quad ==> quad z = hat(x). $

At any fixed $0 < hat(x) < 1$, the real cut can reach the incoming collinear
pole and the virtual cut has zero support. The missing degenerate state is
on the *incoming* side. It consists of #rep([quark 1 and gluon 4], [quark $P - k$ and gluon $k$]) coming in together
with total momentum $P$. The guide $i'$ marks where that initial cut would
pass. Keeping $f'$ fixed and adding this state supplies the missing
initial-state contribution at interior $hat(x)$. In the usual fixed-parton
calculation the remaining initial-state collinear singularity is absorbed
into the parton distribution after combining the relevant graphs.

= Why four orderings stay regular

Take #box[BA | DC], with the bar marking the real cut. Read the *time*
direction at $B$. Both internal lines attached to the photon extend to later
times. For this slice to conserve energy, the photon alone would have to
create an on-shell quark–antiquark pair. The two spatial momenta on the
quark line differ by $bold(q)$. The triangle inequality and the spacelike
photon give

#rep-block(
  $ E_1 + E_2 >= abs(bold(q)) > abs(q^0). $,
  $ abs(bold(P) - bold(k)) + abs(bold(P) + bold(q) - bold(k)) >= abs(bold(q)) > abs(q^0). $,
)

Even in the collinear configuration that saturates the first inequality, the
second stays strict. At the other end of this ordering, all three internal
lines at $C$ arrive from earlier times. There is no external line at $C$ to
carry their positive energy away. Neither slice can develop a pole.

#regular-vertices()

The same inspection works with the time direction reversed. In #box[CAB | D],
three lines *leave* $C$ with no external source of energy. On the next slice
the virtual cut fixes #rep($E_3 = P^0 + q^0$, $abs(bold(P) + bold(q)) = P^0 + q^0$), leaving the gap #rep($-q^0 - E_1 - E_2$, $-q^0 - abs(bold(P) - bold(k)) - abs(bold(P) + bold(q) - bold(k))$).
The same spacelike bound keeps it negative. This is what makes the four
terms regular in both finite-energy collinear limits. The obstruction can
be read at a vertex before doing the spatial loop integral.

= Seeing the pinch

A vanishing denominator does not automatically obstruct integration: if the
contour can bend into the complex plane without crossing a pole, the
singularity is harmless. TOPT exposes genuine *pinches* at two levels—first in
the loop energy $k^0$, and then in the remaining spatial momentum $bold(k)$.

In the virtual cut $f$, the gluon and incoming-quark propagators put poles on
opposite sides of the real $k^0$ axis: #rep($k^0 = E_4 - i 0$, $k^0 = abs(bold(k)) - i 0$)
below and #rep($k^0 = P^0 - E_1 + i 0$, $k^0 = P^0 - abs(bold(P) - bold(k)) + i 0$)
above. Their real-axis separation is literally the TOPT energy gap
#rep($P^0 - E_1 - E_4 + i 0$, $P^0 - abs(bold(P) - bold(k)) - abs(bold(k)) + i 0$).
For $0 < k_parallel < P^0$, taking $k_perp -> 0$ drives these two opposite-side
poles together onto the real axis and traps the $k^0$ contour. Outside that
interval ($k_parallel > P^0$ or $k_parallel < 0$), the two poles that collide
lie on the *same* side of the real axis—no pinch forms, the contour bends
around them, and the TOPT denominator stays strictly negative.

#k0-pinch()

After $k^0$ is integrated out, a two-particle TOPT gap
#rep($E_"in" - E_2 - E_4 + i 0$, $E_"in" - abs(bold(P) + bold(q) - bold(k)) - abs(bold(k)) + i 0$)
vanishes on a surface in spatial momentum space whose gradient is
$nabla_(bold(k))(#rep($E_2 + E_4$, $abs(bold(P) + bold(q) - bold(k)) + abs(bold(k))$)) = hat(bold(Q))_4 - hat(bold(Q))_2$.
At a *normal threshold* ($s > 0$, #rep($E_"in" > E_3$, $E_"in" > abs(bold(P) + bold(q))$)),
this surface is a smooth ellipsoid where the two particle directions differ, so
the gradient is nonzero. In the complex $k_perp$ plane, the two roots sit at
finite separation on opposite sides of the real axis and the contour threads
cleanly between them. Sending #rep($E_"in" -> E_3$, $E_"in" -> abs(bold(P) + bold(q))$)
($s -> 0$) collapses the ellipsoid onto the collinear segment where
$hat(bold(Q))_4 = hat(bold(Q))_2$. The gradient vanishes, the gap becomes
quadratic in $k_perp$, and both poles converge on $k_perp = 0$ from opposite
sides, pinching the transverse contour as well.

#kt-pinch()

= Further reading

Sterman and Venkata develop the intermediate-state and cut rules and the
local cancellation for inclusive observables in
#link("https://arxiv.org/abs/2309.13023")[_Local infrared safety in time-ordered perturbation theory_].
Capatti and Huber treat the extra initial-state cuts and their connection to
parton distributions in
#link("https://arxiv.org/abs/2611.13184")[_The KLN theorem meets collinear factorisation_].
