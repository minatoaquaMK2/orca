--------------------------- MODULE PairedProxy ---------------------------
EXTENDS Naturals, Observations

\* Each row comes from two successive TypeScript resolver calls to the same origin.
\* Columns are required route, returned route, and permission to race direct.
VARIABLES pair, phase
vars == <<pair, phase>>
Ids == 1..2
Init == /\ pair \in ObservedPairs
        /\ phase = <<"idle", "idle">>

Begin(i) ==
  /\ phase[i] = "idle"
  /\ i = 1 \/ phase[1] # "idle"
  /\ phase' = [phase EXCEPT ![i] = "lookup"]
  /\ UNCHANGED pair

\* RoutedWebSocketAgent.createConnection dispatches on the resolved route.
Resolve(i) ==
  /\ phase[i] = "lookup"
  /\ phase' = [phase EXCEPT ![i] =
        CASE pair[i][2] = "reject" -> "failed"
          [] pair[i][2] = "direct" -> "direct"
          [] OTHER -> "tunnel"]
  /\ UNCHANGED pair

\* The optional fallback race can start before or after a tunnel error.
Fallback(i) ==
  /\ phase[i] = "tunnel" /\ pair[i][3]
  /\ phase' = [phase EXCEPT ![i] = "direct"]
  /\ UNCHANGED pair

Finish(i) ==
  /\ phase[i] \in {"direct", "tunnel"}
  /\ \E outcome \in {"connected", "failed"} :
       phase' = [phase EXCEPT ![i] = outcome]
  /\ UNCHANGED pair

Done == /\ \A i \in Ids : phase[i] \in {"connected", "failed"}
        /\ UNCHANGED vars
Next == (\E i \in Ids : Begin(i) \/ Resolve(i) \/ Fallback(i) \/ Finish(i)) \/ Done

CorrectRoute == \A i \in Ids :
  phase[i] \notin {"idle", "lookup"} => pair[i][1] = pair[i][2]
NoDirectFallback == \A i \in Ids : phase[i] = "direct" => pair[i][1] = "direct"
=============================================================================
