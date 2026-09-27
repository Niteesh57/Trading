import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Check, Search, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Custom Liquid Glass Dropdown Component
 * Replaces generic HTML <select> with a sleek frosted glassmorphism menu.
 * Features specular top highlight, search filtering for long lists,
 * checkmarks, smooth animations, and iOS squircle aesthetics.
 */
export function GlassDropdown({
  options = [],
  value,
  onChange,
  icon: Icon,
  className = '',
  placeholder = 'Select option',
  align = 'left',
  minWidth = '190px',
  searchable = false,
  triggerStyle = {},
  renderTrigger,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
        setFilterQuery('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-focus search input when opening
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  const filteredOptions = useMemo(() => {
    if (!filterQuery.trim()) return options;
    const q = filterQuery.toLowerCase().trim();
    return options.filter((opt) =>
      (opt.label || '').toLowerCase().includes(q) ||
      (opt.value || '').toString().toLowerCase().includes(q)
    );
  }, [options, filterQuery]);

  const shouldShowSearch = searchable || options.length > 8;

  return (
    <div
      className={`glass-dropdown-wrapper ${isOpen ? 'is-open' : ''} ${className}`}
      ref={dropdownRef}
      style={{ position: 'relative', display: 'inline-block', zIndex: isOpen ? 1000 : 'auto' }}
    >
      {/* Trigger Button */}
      {renderTrigger ? (
        renderTrigger({
          isOpen,
          selectedOption,
          toggle: () => setIsOpen(!isOpen),
        })
      ) : (
        <button
          type="button"
          className={`glass-dropdown-trigger ${isOpen ? 'open' : ''}`}
          onClick={() => setIsOpen(!isOpen)}
          style={{ minWidth, ...triggerStyle }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', overflow: 'hidden' }}>
            {Icon && <Icon size={15} className="glass-dropdown-icon" />}
            <span className="glass-dropdown-label" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
          </div>
          <ChevronDown
            size={14}
            className={`glass-dropdown-chevron ${isOpen ? 'rotate' : ''}`}
          />
        </button>
      )}

      {/* Floating Liquid Glass Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={`glass-dropdown-menu ${align === 'right' ? 'align-right' : 'align-left'}`}
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              [align === 'right' ? 'right' : 'left']: 0,
              zIndex: 99999,
              minWidth: '220px',
              maxWidth: '340px',
            }}
          >
            {/* Liquid Glass Specular Top Highlight */}
            <div className="glass-dropdown-specular" />

            {/* Quick Search Filter if list is long */}
            {shouldShowSearch && (
              <div className="glass-dropdown-search-bar">
                <Search size={13} color="#94a3b8" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Filter options..."
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  className="glass-dropdown-search-input"
                />
                {filterQuery && (
                  <button
                    type="button"
                    onClick={() => setFilterQuery('')}
                    className="glass-dropdown-clear-btn"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            )}

            {/* Scrollable Options List */}
            <div className="glass-dropdown-options-list" style={{ maxHeight: '280px', overflowY: 'auto' }}>
              {filteredOptions.length === 0 ? (
                <div style={{ padding: '0.8rem 1rem', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'center' }}>
                  No matches found
                </div>
              ) : (
                filteredOptions.map((option) => {
                  const isSelected = option.value === value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`glass-dropdown-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => {
                        onChange(option.value);
                        setIsOpen(false);
                        setFilterQuery('');
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, overflow: 'hidden' }}>
                        {option.icon && <option.icon size={14} style={{ color: isSelected ? '#2563eb' : '#64748b' }} />}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {option.label}
                        </span>
                      </div>
                      {option.badge && (
                        <span className="glass-dropdown-badge">{option.badge}</span>
                      )}
                      {isSelected && <Check size={14} className="glass-dropdown-check" />}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
