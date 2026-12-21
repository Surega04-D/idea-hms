# CARE reception and attendance reference

Inspected `amalnathkp13-boop/care`, `develop` at
`f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd`. The branch SHA was resolved from
GitHub and the files below were read from that exact fetched commit. This is a
source comparison, not a CARE runtime acceptance test.

| Workflow | CARE source | Idea HMS adaptation |
| --- | --- | --- |
| Patient registration | The shared [PatientRegistration component](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/components/Patient/PatientRegistration.tsx) collects name, phone, sex, DOB or age and further details; configuration controls minimal registration. | Queue registration reuses the existing full Patients form: name, DOB, sex, phone and optional address. Patient and token save together. |
| Arrival and numbering | [TokenQueue and Token](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/care/emr/models/scheduling/token.py) retain facility, dated queue, patient, number, status and optional booking. CARE numbers separately by queue/category and does not reuse deleted numbers. | One daily clinic queue, permanent sequential tokens and no duplicate active token for the same patient. Closed tokens remain in Records. |
| Call next | [Queue actions](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/care/emr/api/viewsets/scheduling/token_queue.py#L208-L243) lock the queue, choose the earliest created waiting token and assign it to a service point. | Clinic lock, earliest arrival first and one called patient at a time. Call next and Done remain separate simple actions. |
| Appointment arrivals | [TokenGenerationSheet](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/pages/Appointments/components/TokenGenerationSheet.tsx) generates a token from an appointment; the Token model retains the booking link. | Check-in gives or reuses a linked token. An unarrived booking does not increase arrival counts. |
| Current and finished work | [ManageQueue](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/pages/Facility/queues/ManageQueue.tsx) separates ongoing and completed work; [finished tokens](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/pages/Facility/queues/ManageQueueFinishedTab.tsx) retain patient, token, status and encounter/service point links. | Queue shows today's waiting/called patients. Records shows arrivals, called/finished times, waiting duration and status. Finishing a token does not complete clinical notes or billing. |
| Date history and counts | [QueuesIndex](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/frontend/src/pages/Facility/queues/QueuesIndex.tsx) filters by date. The [summary endpoint](https://github.com/amalnathkp13-boop/care/blob/f1cc87d746aa1bbb69b72bdcb577c5ef46c57efd/care/emr/api/viewsets/scheduling/token_queue.py#L245-L263) groups counts by token category and status. | Records selects a date and shows total arrivals, walk-ins, appointment arrivals, completed and waiting/called counts. |

Walk-in versus Appointment is an explicit Idea HMS arrival field. CARE's inspected
Token model has a booking link and configurable categories, but no dedicated
walk-in arrival-type field; its category/status summary is not a prebuilt walk-in
attendance report. Idea HMS records the type directly rather than guessing it
from whether a patient has a booking. Older preview entries without a type show
Not recorded.

Counts represent arrival tokens, not unique patients or completed clinical visits.
A completed patient returning later can have another arrival. Cancelled/skipped
entries remain in the arrival total and show their own status in the record list.
The clinic adaptation adds explicit arrival, call and finish timestamps. It keeps
one queue rather than adding CARE's resource/category/service-point setup.
