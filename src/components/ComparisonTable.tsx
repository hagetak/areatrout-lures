import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Typography,
  Box,
} from '@mui/material';
import type { BrandListItem, LureListItem } from '../../lib/listData';
import {
  getVariationBuoyancy,
  mapBodyMaterialToJapanese,
  mapBuoyancyToShortCode,
  mapCategoryToJapanese,
} from '../../lib/utils';

interface ComparisonTableProps {
  lures: LureListItem[];
  brands: BrandListItem[];
}

const getBrandName = (brandId: string, brands: BrandListItem[]) => {
  const brand = brands.find((b) => b.id === brandId);
  return brand ? brand.name : brandId;
};

export const ComparisonTable: React.FC<ComparisonTableProps> = ({ lures, brands }) => {
  return (
    <TableContainer component={Paper} variant="outlined">
      <Table sx={{ minWidth: 650 }} aria-label="エリアトラウトルアー比較表">
        <TableHead>
          <TableRow>
            <TableCell>ルアー名</TableCell>
            <TableCell>メーカー</TableCell>
            <TableCell>種別</TableCell>
            <TableCell>浮力</TableCell>
            <TableCell>素材</TableCell>
            <TableCell>サイズ・自重展開</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {lures.map((lure) => (
            <TableRow
              key={lure.id}
              sx={{ '&:last-child td, &:last-child th': { border: 0 } }}
            >
              <TableCell component="th" scope="row">
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {lure.nameJa || lure.name}
                </Typography>
              </TableCell>
              <TableCell>{getBrandName(lure.brandId, brands)}</TableCell>
              <TableCell>{mapCategoryToJapanese(lure.category)}</TableCell>
              <TableCell>{mapBuoyancyToShortCode(lure.buoyancy)}</TableCell>
              <TableCell>{mapBodyMaterialToJapanese(lure.bodyMaterial)}</TableCell>
              <TableCell>
                <Box>
                  {lure.variations.map((v) => (
                    <Typography key={v.name} variant="body2" component="div">
                      {`${v.name} [${mapBuoyancyToShortCode(getVariationBuoyancy(lure, v))}]: ${v.lengthMm !== undefined ? `${v.lengthMm}mm / ` : ''}${v.weightG}g`}
                    </Typography>
                  ))}
                </Box>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
};
