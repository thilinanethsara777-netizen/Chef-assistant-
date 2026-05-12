// This file is injected into the external webpage (e.g., stocktake-online.com)
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'magicFill') {
      const items = request.data;
      let filledCount = 0;
      
      // Select standard input fields that could be quantities
      const inputElements = document.querySelectorAll('input[type="number"], input[type="text"]');
      
      items.forEach(item => {
          inputElements.forEach(input => {
              // Look at the input's surrounding DOM (row, label, containing div)
              const container = input.closest('tr, li, .item-container, div');
              
              if (container && (container.textContent.toLowerCase().includes(item.name.toLowerCase()))) {
                  // If we found a match, inject the quantity
                  input.value = item.quantity;
                  
                  // Trigger React/Angular/Vanilla change events
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  input.dispatchEvent(new Event('change', { bubbles: true }));
                  
                  // Give it a brief green background to show it was filled
                  const originalBg = input.style.backgroundColor;
                  input.style.backgroundColor = '#dcfce7'; // green-100
                  setTimeout(() => {
                    input.style.backgroundColor = originalBg;
                  }, 2000);

                  filledCount++;
              }
          });
      });

      sendResponse({ success: true, count: filledCount });
  }
  return true; // Keep the message channel open for async response
});
