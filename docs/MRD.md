# POLICYDESK
## Market Requirements Document (MRD)

**Document Classification:** Internal  
**Document Type:** Market Requirements Document  
**Product:** PolicyDesk  
**Document Status:** Proposed  
**Version:** 1.0 (ASSUMED document version)  
**Primary Business Owner:** Human Resources (HR)  
**Operational Owner:** Dedicated PolicyDesk Team  

---

## 1. Executive Summary

PolicyDesk is an internal corporate policy information and assistance platform designed to help employees access company policies, procedures, rules, and organisational guidelines efficiently.

The platform provides answers based on approved company documents that employees are authorised to access. Responses are supported by document references and relevant sections to allow employees to verify the information.

PolicyDesk is intended to reduce dependence on informal communication, repeated enquiries, and manual searches through lengthy policy documents.

The platform will operate within the organisation's information security, privacy, access control, and administrative requirements.

## 2. Business Background

Employees regularly require information about organisational policies and procedures. They may consult colleagues, approach senior employees, contact HR or IT, or search through company documents.

These methods can create operational difficulties:

- Employees may not receive an immediate response from colleagues.
- Colleagues may not have the required knowledge or information.
- Relevant information may be difficult to locate in lengthy documents.
- Employees may need to verify received information against the original policy.
- Repeated enquiries can increase the workload of internal support teams.
- Inaccurate or incomplete information can lead to misunderstandings.

PolicyDesk is proposed as a centralised system for retrieving and explaining authorised company policy information.

## 3. Market and User Requirements

### 3.1 Target Users

| User Group | Responsibilities and Requirements |
|---|---|
| Employees | Obtain accurate answers to company policy enquiries and verify responses using source references. |
| HR Team | Maintain, review, verify, and manage official HR policy information. |
| Support Personnel | Handle employee enquiries, review unresolved questions, and manage support tickets. |
| Administrators | Manage organisational access, permissions, system configuration, and audit visibility. |
| Dedicated PolicyDesk Team | Maintain platform operations, monitor response quality, investigate issues, and coordinate improvements. |

### 3.2 Identified User Difficulties

The product interview identified the following difficulties:

- Employees depend on colleagues or manually search company policy documents.
- Colleagues may not know the answer or may be unavailable or unwilling to assist.
- Employees can struggle to locate specific information in policy documents.
- Employees verify answers by referring to the original policy or consulting a senior member.
- Vague responses, misinformation, and inaccurate answers reduce confidence in automated assistance.

These findings are qualitative interview responses. They are not statistical measurements of the wider employee population.

## 4. Product Objectives

PolicyDesk shall aim to:

1. Establish a centralised point of access for authorised company policy information.
2. Provide concise, relevant, and accurate answers supported by document citations.
3. Reduce unnecessary dependence on colleagues for routine policy enquiries.
4. Maintain confidentiality through organisation-level and department-level access control.
5. Provide a clear process for unanswered questions and support escalation.
6. Support the identification, investigation, and correction of inaccurate responses.
7. Maintain reliable availability and consistent service operation.
8. Provide administrative visibility into system activity, performance, and operational health.

## 5. Product Scope

### 5.1 Included in the Initial Release

The initial release shall retain the scope defined in the approved Product Requirements Document.

- Policy question answering with document and section citations.
- Access control by organisation and department.
- Employee sign-in and role-based access.
- Helpdesk assistance with user approval before ticket creation.
- Ticket routing and escalation of unclear enquiries.
- User feedback on responses.
- Privacy rights, including data access and erasure capabilities.
- Administrative monitoring and audit facilities.
- Background document processing and status reporting.
- Operational metrics and system health monitoring.

### 5.2 Excluded from the Initial Release

The following remain outside the initial release scope:

- Single sign-on.
- Direct PDF or Word file upload through the application.
- Voice-based interaction.
- Chat history.
- A dedicated mobile application.
- Answers concerning individual salary or leave balances.

Any change to the agreed product scope must follow the project's approval requirements.

## 6. Business and Operational Requirements

### 6.1 Information Accuracy

- Responses must be grounded in relevant company policy documents.
- Each supported answer must identify its source document and relevant section.
- Unsupported information must not be presented as established company policy.
- When relevant information cannot be found, the system must clearly communicate this.
- Employees must have a way to report inaccurate or incomplete responses.
- Identified errors must be investigated and corrected through an appropriate review process.

### 6.2 Information Security and Access Management

- Employees must access only general documents and documents permitted for their department.
- Administrators may access organisation-wide information according to their authorised role.
- Every private request must undergo server-side authentication and authorisation checks.
- Search results, cached responses, and generated answers must respect the same access restrictions.
- Confidential company information must not be disclosed to unauthorised users.

### 6.3 Employee Support and Escalation

- Employees must be informed when the requested information cannot be located.
- The system must offer the appropriate support-ticket process.
- A ticket must only be created after the employee confirms it.
- Unclear enquiries must be directed to an appropriate human support queue.
- Employees must be able to view their own tickets.

### 6.4 Availability and Reliability

PolicyDesk should be accessible whenever employees need company policy information.

The business objective is continuous access. The technical service-availability target remains **99.5% monthly availability (ASSUMED, as specified in the PRD)** rather than a guarantee of uninterrupted operation.

Maintenance, service interruptions, and operational incidents must be managed through defined procedures.

### 6.5 Governance and Ownership

**Human Resources**

- Acts as the primary business owner of policy information.
- Coordinates policy verification and approval.
- Ensures policy content reflects authorised organisational decisions.

**Dedicated PolicyDesk Team**

- Maintains the application and its operational processes.
- Monitors answer quality and system reliability.
- Investigates reported issues.
- Coordinates technical corrections and improvements.

**Administrators**

- Manage authorised users and access permissions.
- Monitor audit records and system health.
- Support organisational governance requirements.

**Employees**

- Use the platform for legitimate company policy enquiries.
- Verify important decisions against official policy sources where required.
- Report incorrect, incomplete, or inappropriate responses.

## 7. Alternatives and Existing Methods

| Alternative | Benefits | Limitations |
|---|---|---|
| Continue existing practices | No new platform implementation | Continued manual searching and dependence on colleagues |
| Consult colleagues or senior personnel | Human clarification and contextual understanding | Availability and knowledge may vary |
| Search policy documents manually | Direct access to official information | Relevant sections may be difficult to locate |
| Maintain a central FAQ | Simple access to common questions | Requires manual updates and may not cover specific enquiries |
| Purchase an existing product | Potentially faster implementation | Cost, data-location requirements, and vendor dependency |
| Develop PolicyDesk | Can align with internal documents, permissions, and workflows | Requires development, maintenance, and operational oversight |

## 8. Success Criteria and Performance Evaluation

The following are proposed pilot evaluation targets. They are not measured results.

| Success Measure | Proposed Target | Classification |
|---|---|---|
| Questions answered with correct citations | At least 60% of pilot questions | ASSUMED |
| Reduction in repeated helpdesk questions | 30% after one month | ASSUMED |
| Unauthorised document disclosures | Zero | ASSUMED |
| Retrieval quality | Correct document in the top 3 for at least 90% of retrieval cases | ASSUMED, from PRD |
| Service availability | 99.5% monthly | ASSUMED, from PRD |
| Model response performance | 95% of replies within 3 seconds at 2 questions per second | ASSUMED, from PRD |

Actual performance must be established through testing, monitoring, and pilot usage.

## 9. Project Stop Conditions

The project should be reconsidered if:

- Fewer than 40% of answers contain correct citations after two rounds of corrective work. **(ASSUMED)**
- An access-control leak cannot be corrected and successfully tested.
- Monthly operational costs exceed the demonstrated value of employee time saved.

These are proposed decision thresholds, not observed project outcomes.

## 10. Interview and Market Validation

The initial product interview identified employee difficulties and expectations concerning policy information access.

Further validation should be conducted with employees and relevant organisational stakeholders.

The existing interview plan proposes five staff participants. **(ASSUMED sample size)**

Recommended interview questions:

1. Describe the last time you needed to locate a company rule or policy.
2. How did you obtain the information, and how did you verify its accuracy?
3. What would make you distrust an automated policy response?

Additional validation should assess employee adoption, response accuracy, support workload, access-control expectations, and operational cost.

## 11. Risks and Considerations

| Risk | Business Impact | Required Consideration |
|---|---|---|
| Incorrect AI-generated information | Employees may act on misleading guidance | Citation validation, feedback, and human escalation |
| Unauthorised information access | Confidentiality and compliance risks | Strict server-side authorisation and audit controls |
| Outdated policy documents | Responses may reflect superseded rules | HR review and document version management |
| Service interruption | Employees may lose access to policy information | Monitoring, recovery, and operational procedures |
| Excessive operating costs | Reduced financial value | Usage monitoring and organisation-level budgets |
| Low employee adoption | Limited business benefit | Clear interface, useful answers, and employee awareness |

## 12. Relationship with Other Project Documents

This MRD describes the business need and market requirements of PolicyDesk.

The following documents remain authoritative for their respective areas:

- `docs/PRD.md` — Detailed product scope, functional requirements, and non-functional requirements.
- `docs/architecture.md` — System architecture, components, trust boundaries, and scaling approach.
- `AGENTS.md` — Development instructions, design constraints, security rules, quality checks, and approval requirements.
- `docs/POLICYDESK_OPERATING_GUIDELINES.md` — Organisational operating procedures and responsibilities.

Where detailed technical requirements are concerned, the PRD and architecture documents must be followed.

## 13. Document Review and Approval

This document is a proposed requirements baseline.

Business approval should be obtained from the appropriate organisational stakeholders before it is treated as an approved corporate requirement.

Changes to product scope, security requirements, operational responsibilities, or acceptance criteria must be reviewed and documented through the established project approval process.

---

**End of Document**

**Classification Note:** All numerical targets, percentages, quantities, durations, and sample sizes in this MRD are explicitly marked as ASSUMED unless supported by subsequently collected measurements. Requirement identifiers and section numbering are structural references, not measured business results.