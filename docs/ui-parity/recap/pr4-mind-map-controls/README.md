# Task: no quick-connect overlap on mind-map topics (PR #4)

A reported bug: selecting a mind-map topic showed the four quick-connect
handles directly on top of the topic's own add-child `+` button. Quick-connect
handles are now suppressed for elements carrying mind-map metadata; the
topic's `+` control remains the only affordance.

| Screenshot | Shows |
| --- | --- |
| `16-mindmap-topic-controls.png` | Central Topic with its `+` button and no overlapping handles |

Regression test: `mindmap.spec.ts` →
`selected mind-map topics keep their add button without quick-connect overlap`
asserts zero connect handles while the `+` button stays visible and works.
