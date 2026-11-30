import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

const FAQ_ITEMS = [
  {
    id: 'faq-1',
    question: '1. How will I receive disaster warnings?',
    answer: 'You will receive official disaster warnings on your dashboard when an authority issues a warning for your registered location.'
  },
  {
    id: 'faq-2',
    question: '2. Why is it important to register my correct location?',
    answer: 'Your registered location helps the system identify which disaster warnings are relevant to your area.'
  },
  {
    id: 'faq-3',
    question: '3. What should I do after receiving a disaster warning?',
    answer: 'Read the warning carefully, follow the safety instructions, avoid dangerous areas, and take the recommended precautions.'
  },
  {
    id: 'faq-4',
    question: '4. Why am I asked to respond to a disaster warning?',
    answer: 'Your response helps authorities understand whether you have received and understood the warning and whether you have taken safety measures.'
  },
  {
    id: 'faq-5',
    question: '5. How can I report an incident?',
    answer: 'Go to the Incident Reports section, select Report a New Incident, enter the required details, add a photograph if available, and submit your report.'
  },
  {
    id: 'faq-6',
    question: '6. How can I check the status of my incident report?',
    answer: 'Open the Incident Reports section to see your submitted reports and their latest status.'
  },
  {
    id: 'faq-7',
    question: '7. How can I request emergency assistance?',
    answer: 'Open the Emergency Assistance section, provide details about the help you need and your location, and submit your request.'
  },
  {
    id: 'faq-8',
    question: '8. How can I find nearby emergency shelters or medical facilities?',
    answer: 'Visit the Emergency Resources section to view available shelters, medical facilities, and other listed emergency services.'
  },
  {
    id: 'faq-9',
    question: '9. What should I do if I receive a suspicious disaster-related message?',
    answer: 'Do not forward it without checking. Use the Fact-Checking and Rumor Verification section to report suspicious or unverified information.'
  },
  {
    id: 'faq-10',
    question: '10. Is reporting an incident the same as requesting emergency assistance?',
    answer: 'No. An incident report informs authorities about a hazard or unsafe situation. An emergency assistance request is used when you personally need immediate help, such as rescue, medical aid, or evacuation.'
  }
];

export function CitizenFAQSection() {
  const [isSectionOpen, setIsSectionOpen] = useState(true);
  const [openItems, setOpenItems] = useState({});

  const toggleItem = (id) => {
    setOpenItems((prev) => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const toggleSection = () => {
    setIsSectionOpen((prev) => !prev);
  };

  return (
    <section className="citizen-faq-container" aria-label="Frequently Asked Questions">
      <div className="citizen-faq-card">
        {/* Section Header */}
        <div className="citizen-faq-header">
          <div className="citizen-faq-header-left">
            <span className="citizen-faq-icon" aria-hidden="true">?</span>
            <h3 className="citizen-faq-title">Frequently Asked Questions</h3>
          </div>
          <button
            type="button"
            className="citizen-faq-collapse-btn"
            onClick={toggleSection}
            aria-expanded={isSectionOpen}
            aria-label={isSectionOpen ? 'Collapse Frequently Asked Questions' : 'Expand Frequently Asked Questions'}
          >
            {isSectionOpen ? (
              <ChevronUp size={20} className="citizen-faq-chevron-icon" />
            ) : (
              <ChevronDown size={20} className="citizen-faq-chevron-icon" />
            )}
          </button>
        </div>

        {/* Accordion Questions List */}
        {isSectionOpen && (
          <div className="citizen-faq-list" role="region" aria-label="Questions list">
            {FAQ_ITEMS.map((item) => {
              const isOpen = !!openItems[item.id];
              return (
                <div
                  key={item.id}
                  className={`citizen-faq-item${isOpen ? ' citizen-faq-item--open' : ''}`}
                >
                  <button
                    type="button"
                    className="citizen-faq-question-btn"
                    onClick={() => toggleItem(item.id)}
                    aria-expanded={isOpen}
                    aria-controls={`${item.id}-answer`}
                    id={`${item.id}-question`}
                  >
                    <span className="citizen-faq-question-text">{item.question}</span>
                    <ChevronDown
                      size={18}
                      className={`citizen-faq-item-chevron${isOpen ? ' citizen-faq-item-chevron--open' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    id={`${item.id}-answer`}
                    role="region"
                    aria-labelledby={`${item.id}-question`}
                    className={`citizen-faq-answer-wrapper${isOpen ? ' citizen-faq-answer-wrapper--open' : ''}`}
                  >
                    <div className="citizen-faq-answer-inner">
                      <p className="citizen-faq-answer-text">{item.answer}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
