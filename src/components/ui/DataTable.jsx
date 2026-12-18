export function DataTable({ columns, rows, onRowClick, rowKey, bodyClassName = 'divide-y divide-hairline' }) {
  return (
    <div className="overflow-x-auto border border-hairline rounded-lg">
      <table className="w-full text-left border-collapse">
        <thead className="bg-slatecard border-b border-hairline">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={`${col.headerPadding || 'px-4 py-2.5'} ${col.align === 'right' ? 'text-right ' : ''}font-label text-label-sm ${col.headerColor || 'text-inkmuted'}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={bodyClassName}>
          {rows.map((row, idx) => (
            <tr
              key={rowKey ? rowKey(row, idx) : idx}
              tabIndex={onRowClick ? 0 : undefined}
              role={onRowClick ? 'button' : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onRowClick(row);
                      }
                    }
                  : undefined
              }
              className={
                onRowClick
                  ? 'hover:bg-slatehover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-tealcore'
                  : undefined
              }
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`${col.cellPadding || 'px-4 py-2.5'} ${col.align === 'right' ? 'text-right ' : ''}${col.cellClass ? col.cellClass(row) : ''}`}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
