# POLICYDESK
## Corporate Operating Guidelines

**Document Classification:** Internal  
**Document Status:** Proposed Draft  
**Version:** 1.0  
**Policy Owner:** Human Resources (HR)  
**Operational Owner:** Dedicated PolicyDesk Team  
**Approval Authority:** Designated Management / HR Authority  

---

## 1. Purpose

These guidelines establish the operating standards, responsibilities, and governance requirements for PolicyDesk, an enterprise policy information and employee support platform.

PolicyDesk is intended to provide employees with timely access to relevant company policy information while maintaining confidentiality, information security, access control, and accountability.

The platform supports employees in understanding company policies. It does not replace official policy documents, HR decisions, or authorised management approvals.

## 2. Scope

These guidelines apply to:

- Employees using PolicyDesk to obtain policy information.
- HR personnel responsible for policy content and interpretation.
- The dedicated PolicyDesk team responsible for platform operations.
- Administrators responsible for access management and system oversight.
- Support personnel responsible for reviewing and routing employee requests.

The guidelines cover platform usage, policy content management, access control, AI-generated responses, employee feedback, support requests, monitoring, and governance.

### 2.1 Version 1.0 Scope Limitations

The initial release is limited to the capabilities defined in the Product Requirements Document (PRD).

The following are outside the initial release scope:

- Single Sign-On (SSO).
- Direct PDF and Word document uploads.
- Voice-based interaction.
- Chat history.
- Dedicated mobile applications.
- Individual salary and leave-balance queries.

Any expansion of scope must follow the established approval and change-control process.

## 3. Guiding Principles

PolicyDesk shall operate according to the following principles:

1. **Accuracy:** Responses must be grounded in relevant and authorised company policy documents.
2. **Confidentiality:** Employees must only access information permitted by their assigned roles and organisational permissions.
3. **Transparency:** Responses must provide references to the supporting policy document and section.
4. **Accountability:** Important administrative and data-changing activities must be recorded.
5. **Human Oversight:** HR and authorised personnel retain responsibility for official policy interpretation and decisions.
6. **Responsible AI Usage:** AI-generated content must not be treated as an independent source of company authority.

## 4. Roles and Responsibilities

### 4.1 Employees

Employees shall:

- Use PolicyDesk for legitimate company policy enquiries.
- Review the cited policy source when clarification is required.
- Avoid submitting confidential information that is unnecessary for the enquiry.
- Provide feedback when an answer appears inaccurate or incomplete.
- Confirm a proposed support request before its creation.
- Contact HR or authorised support personnel when an issue requires human interpretation.

### 4.2 Human Resources (HR)

HR shall act as the primary policy content owner and shall:

- Maintain the accuracy and relevance of company policy information.
- Review policy amendments before publication.
- Resolve policy interpretation disputes.
- Provide clarification for ambiguous or conflicting policy content.
- Coordinate with the PolicyDesk team on policy-related corrections.

### 4.3 Dedicated PolicyDesk Team

The operational team shall:

- Maintain the availability and operational integrity of the platform.
- Coordinate approved policy content updates.
- Monitor platform performance and service health.
- Review reported response-quality issues.
- Coordinate technical corrections and incident handling.
- Maintain operational documentation and change records.

### 4.4 Administrators

Administrators shall:

- Manage authorised user access and permissions.
- Maintain organisational and departmental access boundaries.
- Monitor audit records and system activity.
- Review platform health and operational metrics.
- Ensure administrative activities follow the approval process.

### 4.5 Support Personnel

Support personnel shall:

- Review requests assigned to their authorised scope.
- Route unresolved or specialised requests to the appropriate personnel.
- Maintain appropriate ticket-handling records.
- Avoid accessing information outside their assigned permissions.

## 5. Policy Content Management

### 5.1 Content Ownership

HR is responsible for the authoritative content of company policies. PolicyDesk acts as an information access and retrieval platform.

### 5.2 Content Updates

Policy documents must be reviewed before being added or updated in the platform.

Each maintained policy document should have appropriate identifying information, including:

- Document title.
- Department or applicable organisational scope.
- Version or revision information, where available.
- Effective date, where applicable.
- Responsible content owner.

### 5.3 Content Accuracy

Outdated, incomplete, conflicting, or ambiguous policy information must be referred to the responsible HR authority for clarification.

The platform must not independently invent policy provisions or resolve conflicting official policies without authorised review.

### 5.4 Publication and Change Control

Policy content changes must be authorised by the appropriate content owner. Material changes must be recorded and handled through the established change-control process.

## 6. Access Control and Information Security

### 6.1 Authentication

Users must authenticate before accessing protected PolicyDesk functionality.

Failed authentication must not expose sensitive account or system information.

### 6.2 Authorisation

Access must be enforced on the server side for every protected request.

Users may access only general company information and department-specific information permitted by their assigned permissions. Administrators may access organisation-wide information only where authorised.

### 6.3 Data Isolation

The platform must maintain strict organisational and departmental access boundaries.

Unauthorised documents, search results, cached responses, and retrieved content must never be exposed across access boundaries.

### 6.4 Credential Protection

Passwords and secret keys must be protected. Credentials must not be printed, logged, exposed in application responses, or committed to source control.

### 6.5 Secure Processing

Document text and model-generated output must be treated as untrusted input.

The system must validate inputs, enforce access permissions, and verify generated responses before presenting them to users.

## 7. AI Response Standards

### 7.1 Source-Based Responses

PolicyDesk should generate answers using relevant, authorised policy content.

Responses should be concise, understandable, and supported by citations identifying the relevant document and section.

### 7.2 Citation Requirements

A response must not be presented as a verified policy answer unless its supporting citation is valid.

The system must not fabricate document references, policy sections, or supporting statements.

### 7.3 Unavailable Information

If no relevant authorised policy information is available, the system must clearly communicate that the answer could not be found.

It must not call the language model when the retrieval process identifies no relevant authorised document.

### 7.4 Human Verification

Employees should verify important or unclear policy matters against the cited official document or with HR.

AI-generated explanations do not override official company policy or authorised HR decisions.

### 7.5 Inaccurate Responses

When an inaccurate response is reported:

1. The issue must be recorded for review.
2. The relevant source document and citation must be checked.
3. The responsible team must identify whether the issue relates to content, retrieval, permissions, or response generation.
4. Corrections must follow the appropriate approval process.
5. The corrected information should be made available through the platform after verification.

The team should use recurring issue reviews to reduce the likelihood of repeated errors.

## 8. Employee Support and Ticket Management

### 8.1 Ticket Creation

PolicyDesk may prepare a support ticket when an enquiry requires human assistance.

A ticket must only be created after the employee explicitly confirms the proposed request.

The system must prevent duplicate creation of the same confirmed action.

### 8.2 Ticket Routing

Requests should be routed to the appropriate support personnel or responsible department.

Requests that cannot be confidently classified must be referred for human review.

### 8.3 Ticket Access

Employees may view their own tickets. Support personnel may access tickets within their authorised organisational scope.

### 8.4 Ticket Resolution

Support personnel should provide appropriate updates and record relevant resolution details.

## 9. Privacy and Data Handling

PolicyDesk must process employee information only for legitimate platform purposes.

The platform must:

- Mask email addresses, phone numbers, and identification numbers before storage and model calls, as required by the project requirements.
- Avoid storing unnecessary personal information.
- Protect questions, answers, credentials, and other confidential information.
- Support authorised employee data-download requests.
- Support authorised erasure requests for question and ticket text.
- Apply the specified 90-day question-text erasure requirement.
- Prevent sensitive information from appearing in application logs or monitoring output.

Data access and handling must follow the organisation's applicable privacy and security requirements.

## 10. Audit, Monitoring, and Reporting

The platform must maintain appropriate audit records for security-relevant and data-changing activities.

Audit records must be tamper-evident and accessible only to authorised personnel.

Operational monitoring should cover:

- Platform availability and service health.
- Response latency.
- Model usage and associated costs.
- Answer quality and citation validity.
- Ticket activity.
- Authentication and access-control events.
- Reported incidents and recurring errors.

Monitoring must not expose confidential employee questions, answers, passwords, or secret credentials.

## 11. Service Availability and Maintenance

The PolicyDesk team is responsible for coordinating routine maintenance and operational monitoring.

Planned maintenance should be communicated to relevant stakeholders where practicable.

Service interruptions, failed processing, or degraded performance must be reviewed and handled through the established incident process.

Recovery procedures must follow the project's documented recovery objectives.

## 12. Incident Reporting and Escalation

Security incidents, suspected unauthorised access, incorrect policy information, and platform failures must be reported to the appropriate responsible team.

Incidents involving access-control failures or potential information exposure must receive priority review.

The responsible team should:

1. Record the incident.
2. Assess its scope and potential impact.
3. Contain the issue where necessary.
4. Notify the appropriate authority.
5. Implement an approved corrective action.
6. Document the outcome and preventive measures.

## 13. Exceptions and Change Management

Exceptions to these guidelines require review and approval from the appropriate authority.

Changes affecting security controls, access permissions, data handling, system architecture, dependencies, or deployment must follow the project's approval requirements.

No change may weaken established security requirements without explicit authorisation.

## 14. Review and Governance

These guidelines should be reviewed periodically by HR and the dedicated PolicyDesk team.

Reviews should consider:

- Changes to company policies.
- Employee feedback.
- Reported inaccuracies.
- Security and privacy incidents.
- Platform performance.
- Changes to approved product requirements.

Revisions must be documented with the appropriate version and approval information.

## 15. Related Documents

The following documents govern the PolicyDesk project and should be read together:

- `docs/MRD.md` — Market Requirements Document.
- `docs/PRD.md` — Product Requirements Document.
- `docs/architecture.md` — System Architecture.
- `AGENTS.md` — Development and Security Rules.

Where an operational guideline appears inconsistent with an approved product or security requirement, the responsible owner must resolve the conflict through formal review rather than silently changing the requirement.

---

**Document End**

*This document is a proposed operating guideline for the PolicyDesk project. It requires review and formal approval by the relevant organisational authority before adoption as an official company policy.*