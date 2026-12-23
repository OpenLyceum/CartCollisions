# Cart Collisions — Model

See the [implementation notes](implementation-notes.md) for acquisition, fitting and table state.

## Overview

**Explosions** releases a spring plunger. **Inelastic** joins carts with
Velcro and **Elastic** uses repelling magnets. **Smart Carts** records one
or two real PASCO ME-1240 carts over Bluetooth. Students measure velocities
before and after each interaction and compare momentum and kinetic energy
in six shared table rows, one per interaction and mass combination.

## Virtual apparatus

Positions increase to the right along a 1.2 m track. The red cart is on the
left. Each cart is 0.17 m long. Each virtual bench draws fixed masses for
its carts and bars within ±4 g of 0.25 kg apiece. Equal mass starts with
empty carts. Unequal mass adds two bars to blue.

In collision runs the centres start at 0.20 m and 0.65 m. A push sets
red's speed to 0.1–1.0 m/s (default 0.4 m/s). In explosions the carts
start touching at track centre. Resting carts can be dragged. Magnetic carts
stay at least 8 cm apart, outside the magnets' range, and a loaded explosion
pair stays 10 cm from each stop so it has room to launch. The three latch settings correspond to
1, 2 and 3 cm of compression, initially 2 cm.

## Interactions

Let $d=x_b-x_r-0.17$ m be the gap, $q=\max(d,0)$ and $w=v_r-v_b$
the closing speed. The following forces act on blue in newtons, using
metres and seconds. Red feels the opposite force.

| Interaction | Force on blue |
|---|---|
| Magnets for $d<0.08$ m | $5.5\times10^{-4}[(q+0.005)^{-2}-(0.085)^{-2}]$ |
| Velcro after engagement | $-3000d+35w$ |
| Released plunger of extension $x_p$ while $d<x_p$ | $200(x_p-q)$ |
| Additional contact for overlapping, unlatched carts | $\max(0,-8000d+6w)$ |

Velcro engages when the carts close to within 1 mm and replaces the bare
contact law. It holds until the student drags the resting carts apart. The
magnets store up to 0.097 J before the bumpers touch, enough to keep the
heaviest carts apart at the fastest push, so no energy goes into contact. End stops use damped contact. Semi-implicit Euler advances
velocity before position in 0.2 ms steps. Rolling resistance reduces speed
by up to $\mu g\Delta t$ each step, with $g=9.81$ m/s² and $\mu$ adjustable
from 0 to 0.02 (default 0.002).

## Ideal comparisons

For red approaching at speed $v$ and blue at rest, let $M=m_r+m_b$.
In the absence of external forces, an elastic collision gives
$v'_r=(m_r-m_b)v/M$ and $v'_b=2m_r v/M$. Sticking gives both carts
$v'=m_r v/M$ and removes the fraction $m_b/M$ of the initial kinetic energy.
An explosion from rest preserves zero total momentum. The spring initially
stores $\tfrac12 k x_p^2$, or 0.04 J at the default setting ($k=200$ N/m).

## What the graphs measure

Record zeroes wheel travel. Virtual positions are rounded to encoder counts
of 0.09895 m / 816 (about 0.121 mm) at 50, 100 or 250 Hz, initially 100 Hz.
The blue cart faces left by default. Use Change Sign to put both positions
in a common frame before combining velocities. On both screens velocity
comes from a centred five-sample least-squares slope, moved inward at the
ends and shortened if necessary.

Virtual force is the interaction between carts in each selected frame.
On hardware the position sign switch leaves the force channel unchanged.
Hardware defaults to 50 Hz. Each position sample takes the most recent
available force, so a short peak may be missed or repeated.

## Fits and tables

The shaded interval includes both endpoints. A line $y=at+b$ needs at
least two distinct sample times. The position slope gives velocity. For
$n>2$ the reported slope standard error is
$\sqrt{\sum r_i^2/[(n-2)\sum(t_i-\bar t)^2]}$ for residuals $r_i$.
With two points the display uses zero, though the scatter cannot be
estimated. Velocity and force plots report interval means. A position
slope or mean velocity can be sent to Table 1 rounded to 0.001 m/s.

For each run, from Table 1's measured masses and velocities:

- Δv = v_f − v_i, Δp = m Δv for each cart (eq. 1).
- E = ½ m v² for each cart before and after (eq. 3).
- E_f − E_i is the change in the total, and (E_f − E_i)/E_i is given in percent.
  The percentage stays blank for E_i below 10⁻¹² J or below a tenth of E_f, which
  covers a launch from rest even when a resting cart's fit is not exactly zero.

A typed value is marked correct when it is within 2 % of the expected value or a
small absolute floor (2 mm/s, 0.001 kg·m/s, 0.06 mJ for one energy, 0.25 mJ for
E_f − E_i, 1 percentage point), which allows for rounding to the decimals shown.

## Simplifications and assumptions

The bumper laws approximate finite interactions. The ideal comparisons
assume no friction, stop impulse or unintended hard contact. A fit across
the interaction mixes changing velocities. The tables check arithmetic
against the entered measurements, so an inconsistent choice of signs can
still pass the calculation check.

## References

- [Apparatus and force constants](../src/CartCollisionsConstants.ts) specify
  the virtual ME-1240 and mass bars.
- The [Smart Cart decoder](../src/smart-carts/model/smartCartStream.ts)
  records the PASCO encoder and force conversion assumptions.
