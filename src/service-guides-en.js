export const englishGuides = {
  'گودبرداری': {
    hook: 'Received two excavation quotations per cubic metre? Check whether both include soil transport, site constraints and the same scope of excavation support.',
    intro: 'For an excavation quotation in Karaj and Alborz, ARCPOL reviews the excavation dimensions and levels, ground information, approved drawings, adjoining properties, access and the agreed scope.',
    scope: ['Review project documentation and distinguish excavation, loading, transport and any demolition works.', 'Clarify the measurement basis against approved drawings and levels.', 'Review plant access, haulage arrangements and authorised disposal requirements.', 'Coordinate excavation with the approved support design and qualified project team. Geotechnical investigations and excavation support are assessed separately where needed.'],
    stages: [['Document review and site visit','Identify the site information, design and access constraints, and any missing records.'], ['Quantity takeoff and quotation','Clarify volumes, loading and haulage, exclusions, quotation validity and scope.'], ['Preparation and execution','Proceed only within the approved design, permits and instructions of qualified project personnel.'], ['Records and handover','Record agreed quantities and authorised changes, and clarify final checks under the contract.']],
    costFactors: ['Measured excavation volume and levels.', 'Soil conditions, buried obstructions, water and plant access.', 'Loading, haul distance and authorised disposal, including whether these are in the quoted rate.', 'Separately defined excavation support, monitoring and associated works where required.'],
    prepare: 'Share the project location, dimensions, excavation levels and sections, available soil investigation and information about neighbouring buildings. Specify whether the requested quotation includes hauling and support; identify unavailable documents.',
    question: 'Can the cost be set from depth or area alone?',
    answer: 'No. The measured volume, soil conditions, access, haulage and required support affect the scope. Iranian National Building Regulations Part 7, Chapter 7-3, addresses multiple excavation assessment factors.',
    faq: [['How much does excavation cost per cubic metre?','A current quotation requires project quantities, ground conditions and access, haulage and an agreed scope.'],['Is soil transport included?','Only if the quotation explicitly includes loading, transport and disposal.'],['How long will excavation take?','Duration depends on quantities, approved sequencing, access, haulage and ground conditions.'],['What about excavation beside an existing building?','Qualified project personnel must assess the neighbouring structures and approve the relevant support and safety measures before work begins.'],['Is excavation support included?','Only if specifically defined in the quotation and the responsibilities and qualifications have been established.']],
    references: [{href:'/articles/8/',title:'Iranian National Building Regulations, Part 7, Chapter 7-3 (4th edition, 1400)'},{href:'/articles/16/',title:'Iranian National Building Regulations, Part 12, Section 12-9-2 (5th edition, 1403)'},{href:'/articles/29/',title:'Publication 55, Volume 2: demolition and geotechnics (applicable contractual scope)'}]
  },
  'پایدارسازی گودهای عمیق': {
    intro: 'ARCPOL provides design, execution, supervision and monitoring for excavation support, according to site conditions and the agreed project scope.',
    scope: ['Review the site plan, excavation dimensions and available ground information', 'Identify neighbouring structures and site access constraints', 'Clarify the requested scope with the project team'],
    prepare: 'Share the site location, excavation sections, available ground investigation report, boundary conditions and project stage.',
    question: 'How is a support method selected?',
    answer: 'The designer considers the soil, groundwater, neighbouring structures and loads around the excavation along with project requirements.',
    faq: [['How are time and cost determined?', 'Excavation dimensions, site conditions and the requested scope inform the quotation.']]
  },
  'نیلینگ و انکراژ': {
    intro: 'ARCPOL provides design, execution, supervision and monitoring for soil nailing and ground anchors, according to the agreed project scope.',
    scope: ['Review drawings and wall sections', 'Review the quantities and specifications in the design', 'Clarify site access and the requested execution scope'],
    prepare: 'Provide current drawings, quantities, excavation sequence, site constraints and the intended schedule.',
    question: 'Is wall area alone enough for an estimate?',
    answer: 'The design, quantities, access and scope of work also need review. Pricing is provided after inquiry.',
    faq: [['What if the design is incomplete?', 'Share the available information and identify the outstanding documents for an initial review.']]
  }
}
